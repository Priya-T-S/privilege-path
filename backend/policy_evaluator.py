"""Small, deterministic subset of AWS IAM policy evaluation.

This module intentionally does not claim to implement the complete AWS
authorization model.  It evaluates statement applicability for the requested
action, resource, principal, and an optional request context so callers can
avoid treating unrelated denies as blocking access.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import fnmatch
from typing import Any, Iterable


SUPPORTED_CONDITION_OPERATORS = {
    "StringEquals",
    "StringLike",
    "ArnEquals",
    "ArnLike",
    "Bool",
    "Null",
}


@dataclass(frozen=True)
class StatementMatch:
    """The result of evaluating one policy statement for one request."""

    statement_index: int
    effect: str
    status: str  # applies, not_applicable, unresolved
    reasons: tuple[str, ...] = ()


@dataclass
class PolicyEvaluation:
    """Applicable allows, denies, and unresolved statement evaluations."""

    allows: list[StatementMatch] = field(default_factory=list)
    denies: list[StatementMatch] = field(default_factory=list)
    unresolved: list[StatementMatch] = field(default_factory=list)


def as_list(value: Any) -> list[Any]:
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def matches_pattern(value: Any, pattern: Any, *, ignore_case: bool = False) -> bool:
    """Match a string against an IAM-style glob pattern.

    IAM action matching is case-insensitive; ARN/resource matching is kept
    case-sensitive because ARN components are generally case-sensitive.
    Invalid non-string patterns never match.
    """
    if not isinstance(value, str) or not isinstance(pattern, str) or not pattern:
        return False
    if ignore_case:
        value, pattern = value.lower(), pattern.lower()
    return fnmatch.fnmatchcase(value, pattern)


def matches_any(value: str, patterns: Iterable[Any], *, ignore_case: bool = False) -> bool:
    return any(matches_pattern(value, pattern, ignore_case=ignore_case) for pattern in patterns)


def matches_action(statement: dict[str, Any], action: str) -> bool:
    actions = statement.get("Action")
    if actions is not None and matches_any(action, as_list(actions), ignore_case=True):
        return True

    not_actions = statement.get("NotAction")
    if not_actions is not None and not matches_any(action, as_list(not_actions), ignore_case=True):
        return True

    return False


def matches_resource(
    statement: dict[str, Any],
    resource: str,
    *,
    implicit_resource: bool = False,
) -> bool:
    resources = statement.get("Resource")
    if resources is not None and matches_any(resource, as_list(resources)):
        return True

    not_resources = statement.get("NotResource")
    if not_resources is not None and not matches_any(resource, as_list(not_resources)):
        return True

    # Trust policies commonly omit Resource; the role resource is implicit.
    return implicit_resource and resources is None and not_resources is None


def _principal_values(principal: Any, key: str) -> list[Any]:
    if principal == "*":
        return ["*"]
    if not isinstance(principal, dict):
        return []
    return as_list(principal.get(key))


def principal_matches(principal: Any, identity_arn: str) -> bool:
    """Match common AWS trust principals, including wildcard ARN patterns."""
    if principal == "*":
        return True
    if not isinstance(identity_arn, str):
        return False

    for key in ("AWS", "Principal"):
        for candidate in _principal_values(principal, key):
            if candidate == "*" or matches_pattern(identity_arn, candidate):
                return True

            if isinstance(candidate, str) and candidate.endswith(":root"):
                identity_parts = identity_arn.split(":")
                candidate_parts = candidate.split(":")
                if len(identity_parts) > 4 and len(candidate_parts) > 4:
                    if identity_parts[4] == candidate_parts[4]:
                        return True
    return False


def _context_value(context: dict[str, Any] | None, key: str) -> tuple[bool, Any]:
    if context is None or key not in context:
        return False, None
    return True, context[key]


def evaluate_conditions(
    condition: Any,
    context: dict[str, Any] | None,
) -> tuple[str, tuple[str, ...]]:
    """Evaluate a small, explicit condition subset.

    Returns ``true``, ``false``, or ``unresolved``. Missing context and
    unsupported operators are never silently treated as either outcome.
    """
    if not condition:
        return "true", ()
    if not isinstance(condition, dict):
        return "unresolved", ("Condition is not an object.",)

    unresolved: list[str] = []
    for operator, entries in condition.items():
        base_operator = operator.split(":")[-1]
        if base_operator not in SUPPORTED_CONDITION_OPERATORS or ":" in operator and operator.startswith("For"):
            unresolved.append(f"Unsupported condition operator: {operator}.")
            continue
        if not isinstance(entries, dict):
            unresolved.append(f"Condition values for {operator} are malformed.")
            continue

        for key, expected in entries.items():
            present, actual = _context_value(context, key)
            if not present:
                unresolved.append(f"Missing context key: {key}.")
                continue

            expected_values = [str(value).lower() for value in as_list(expected)]
            actual_values = [str(value).lower() for value in as_list(actual)]
            if base_operator == "Null":
                matches = (not present) == (str(expected).lower() == "true")
            elif base_operator == "Bool":
                matches = any(value in {"true", "false"} and value == actual_value for value in expected_values for actual_value in actual_values)
            elif base_operator in {"StringEquals", "ArnEquals"}:
                matches = any(value == actual_value for value in expected_values for actual_value in actual_values)
            else:
                matches = any(
                    fnmatch.fnmatchcase(actual_value, value)
                    for value in expected_values
                    for actual_value in actual_values
                )
            if not matches:
                return "false", ()

    if unresolved:
        return "unresolved", tuple(unresolved)
    return "true", ()


def evaluate_policy(
    policy: dict[str, Any],
    *,
    action: str,
    resource: str,
    principal: Any = None,
    identity_arn: str | None = None,
    context: dict[str, Any] | None = None,
    implicit_resource: bool = False,
) -> PolicyEvaluation:
    """Evaluate statement applicability without combining AWS policy sources."""
    result = PolicyEvaluation()
    statements = policy.get("Statement", []) if isinstance(policy, dict) else []
    statements = as_list(statements)

    for index, statement in enumerate(statements):
        if not isinstance(statement, dict) or statement.get("Effect") not in {"Allow", "Deny"}:
            continue
        reasons: list[str] = []
        if not matches_action(statement, action):
            continue
        if not matches_resource(statement, resource, implicit_resource=implicit_resource):
            continue

        statement_principal = statement.get("Principal")
        statement_not_principal = statement.get("NotPrincipal")
        if principal is not None:
            if statement_principal is not None and not principal_matches(statement_principal, principal):
                continue
            if statement_not_principal is not None and principal_matches(statement_not_principal, principal):
                continue
        elif statement_principal is not None or statement_not_principal is not None:
            # Principal-bearing statements are not identity-policy grants.
            continue

        condition_status, condition_reasons = evaluate_conditions(statement.get("Condition"), context)
        reasons.extend(condition_reasons)
        match = StatementMatch(index, statement["Effect"], "unresolved" if condition_status == "unresolved" else "applies" if condition_status == "true" else "not_applicable", tuple(reasons))
        if match.status == "unresolved":
            result.unresolved.append(match)
        elif match.status == "applies":
            (result.allows if match.effect == "Allow" else result.denies).append(match)

    return result
