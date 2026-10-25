from typing import Any

from policy_evaluator import (
    as_list,
    evaluate_policy,
    matches_pattern,
    principal_matches,
)


ASSUME_ROLE_ACTION = "sts:AssumeRole"


def matches_action(pattern: str, action: str) -> bool:
    """Match an individual IAM action pattern case-insensitively."""
    return matches_pattern(action, pattern, ignore_case=True)


def parse_policy(policy: dict[str, Any]) -> list[dict[str, Any]]:
    """Extract normalized statements without claiming full IAM evaluation."""
    statements = as_list(policy.get("Statement", []))
    parsed = []
    for index, statement in enumerate(statements):
        if not isinstance(statement, dict):
            continue
        effect = statement.get("Effect")
        if effect not in {"Allow", "Deny"}:
            continue
        parsed.append({
            "statement_index": index,
            "effect": effect,
            "actions": as_list(statement.get("Action")),
            "not_actions": as_list(statement.get("NotAction")),
            "resources": as_list(statement.get("Resource")),
            "not_resources": as_list(statement.get("NotResource")),
            "principal": statement.get("Principal"),
            "not_principal": statement.get("NotPrincipal"),
            "condition": statement.get("Condition"),
            "has_condition": bool(statement.get("Condition")),
        })
    return parsed


def extract_assume_role_candidates(
    identity: dict[str, Any],
    target_role: dict[str, Any],
    context: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Find an evidence-backed AssumeRole candidate.

    This evaluates the relevant action, role ARN, principal, conditions, and
    explicit denies. It remains a policy-context analyzer rather than a full
    AWS authorization simulator: boundaries, SCPs, session policies, and
    other policy sources are reported as limitations.
    """
    identity_arn = identity.get("arn")
    role_arn = target_role.get("arn")
    if not isinstance(identity_arn, str) or not isinstance(role_arn, str):
        return []

    identity_evaluation = _evaluate_identity_policies(
        identity.get("policies", []), role_arn, context
    )
    trust_policy = target_role.get("trust_policy", {})
    trust_evaluation = evaluate_policy(
        trust_policy,
        action=ASSUME_ROLE_ACTION,
        resource=role_arn,
        principal=identity_arn,
        context=context,
        implicit_resource=True,
    )

    identity_allows = identity_evaluation.allows + [
        item for item in identity_evaluation.unresolved if item.effect == "Allow"
    ]
    trust_allows = trust_evaluation.allows + [
        item for item in trust_evaluation.unresolved if item.effect == "Allow"
    ]

    if not identity_allows or not trust_allows:
        return []

    identity_denies = identity_evaluation.denies
    trust_denies = trust_evaluation.denies
    unresolved = identity_evaluation.unresolved + trust_evaluation.unresolved
    blocked = bool(identity_denies or trust_denies)
    requires_review = bool(unresolved)

    if blocked:
        status = "blocked_by_explicit_deny"
    elif requires_review:
        status = "requires_policy_evaluation"
    else:
        status = "candidate"

    warnings = []
    if blocked:
        warnings.append("A relevant explicit deny blocks this transition.")
    if requires_review:
        warnings.append("A matching statement has missing or unsupported condition context.")
    warnings.append(
        "Permission boundaries, SCPs, session policies, resource policies, "
        "and other AWS authorization controls are not fully evaluated."
    )

    return [{
        "from_id": identity.get("id", identity_arn),
        "to_id": target_role.get("id", role_arn),
        "relationship": "can_assume_role_candidate",
        "evidence": {
            "identity_policy_statements": [item.statement_index for item in identity_allows],
            "trust_policy_statements": [item.statement_index for item in trust_allows],
            "identity_deny_statements": [item.statement_index for item in identity_denies],
            "trust_deny_statements": [item.statement_index for item in trust_denies],
            "unresolved_statements": [item.statement_index for item in unresolved],
        },
        "status": status,
        "warnings": warnings,
    }]


def _evaluate_identity_policies(
    policies: Any,
    role_arn: str,
    context: dict[str, Any] | None,
):
    combined = evaluate_policy({}, action=ASSUME_ROLE_ACTION, resource=role_arn, context=context)
    for policy in as_list(policies):
        if not isinstance(policy, dict):
            continue
        evaluation = evaluate_policy(
            policy,
            action=ASSUME_ROLE_ACTION,
            resource=role_arn,
            context=context,
        )
        combined.allows.extend(evaluation.allows)
        combined.denies.extend(evaluation.denies)
        combined.unresolved.extend(evaluation.unresolved)
    return combined
