"""Application-level IAM evaluation contract for the supported policy subset."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from policy_evaluator import PolicyEvaluation, StatementMatch, as_list, evaluate_policy


Decision = Literal[
    "allowed",
    "explicit_deny",
    "implicit_deny",
    "conditional",
    "unresolved",
    "unsupported",
]
Confidence = Literal["high", "medium", "low"]


class PolicyEvaluationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: str = Field(..., min_length=1, max_length=256)
    resource: str = Field(..., min_length=1, max_length=2048)
    principal: str | dict[str, Any] | None = None
    identity_policies: list[dict[str, Any]] = Field(default_factory=list, max_length=100)
    trust_policy: dict[str, Any] | None = None
    resource_policy: dict[str, Any] | None = None
    permission_boundary: dict[str, Any] | None = None
    organization_policy: dict[str, Any] | None = None
    session_policy: dict[str, Any] | None = None
    context: dict[str, Any] = Field(default_factory=dict, max_length=100)

    @model_validator(mode="after")
    def validate_policy_size(self) -> "PolicyEvaluationRequest":
        for name, policy in (
            ("trust_policy", self.trust_policy),
            ("resource_policy", self.resource_policy),
            ("permission_boundary", self.permission_boundary),
            ("organization_policy", self.organization_policy),
            ("session_policy", self.session_policy),
        ):
            if policy is not None and len(str(policy)) > 512_000:
                raise ValueError(f"{name} exceeds the 512 KB evaluation limit.")
        return self


class StatementEvidence(BaseModel):
    source: str
    statement_index: int
    effect: Literal["Allow", "Deny"]
    reasons: list[str] = Field(default_factory=list)


class PolicyEvaluationEvidence(BaseModel):
    applicable_allow_statements: list[StatementEvidence] = Field(default_factory=list)
    applicable_deny_statements: list[StatementEvidence] = Field(default_factory=list)
    unresolved_statements: list[StatementEvidence] = Field(default_factory=list)


class PolicyEvaluationResponse(BaseModel):
    decision: Decision
    confidence: Confidence
    evidence: PolicyEvaluationEvidence
    missing_context: list[str] = Field(default_factory=list)
    unsupported_semantics: list[str] = Field(default_factory=list)
    explanations: list[str] = Field(default_factory=list)
    policy_sources_evaluated: list[str] = Field(default_factory=list)


def evaluate_request(request: PolicyEvaluationRequest) -> PolicyEvaluationResponse:
    """Combine supported policy sources without claiming full AWS equivalence."""
    evidence = PolicyEvaluationEvidence()
    missing_context: list[str] = []
    unsupported: list[str] = []
    explanations: list[str] = []
    sources: list[str] = []

    identity_eval = _evaluate_policy_list(
        request.identity_policies,
        source_prefix="identity_policy",
        request=request,
        unsupported=unsupported,
    )
    sources.extend(f"identity_policy[{index}]" for index in range(len(request.identity_policies)))

    _append_evidence(evidence, identity_eval, "identity_policy")
    _collect_unresolved(identity_eval, missing_context, unsupported)

    trust_eval: PolicyEvaluation | None = None
    if request.trust_policy is not None:
        sources.append("trust_policy")
        trust_eval = _evaluate_single(
            request.trust_policy,
            source="trust_policy",
            request=request,
            unsupported=unsupported,
        )
        _append_evidence(evidence, trust_eval, "trust_policy")
        _collect_unresolved(trust_eval, missing_context, unsupported)

    constraint_evals: list[tuple[str, PolicyEvaluation]] = []
    for name, policy in (
        ("permission_boundary", request.permission_boundary),
        ("organization_policy", request.organization_policy),
        ("session_policy", request.session_policy),
    ):
        if policy is None:
            continue
        sources.append(name)
        evaluation = _evaluate_single(policy, source=name, request=request, unsupported=unsupported)
        constraint_evals.append((name, evaluation))
        _append_evidence(evidence, evaluation, name)
        _collect_unresolved(evaluation, missing_context, unsupported)

    resource_eval: PolicyEvaluation | None = None
    if request.resource_policy is not None:
        sources.append("resource_policy")
        resource_eval = _evaluate_single(
            request.resource_policy,
            source="resource_policy",
            request=request,
            unsupported=unsupported,
        )
        _append_evidence(evidence, resource_eval, "resource_policy")
        _collect_unresolved(resource_eval, missing_context, unsupported)

    deny_evaluations = [identity_eval]
    if trust_eval is not None:
        deny_evaluations.append(trust_eval)
    deny_evaluations.extend(evaluation for _, evaluation in constraint_evals)
    if resource_eval is not None:
        deny_evaluations.append(resource_eval)

    if any(evaluation.denies for evaluation in deny_evaluations):
        explanations.append("At least one applicable explicit Deny matches the requested action and resource.")
        return _response("explicit_deny", "high", evidence, missing_context, unsupported, explanations, sources)

    if any(evaluation.unresolved for evaluation in deny_evaluations):
        explanations.append("A matching statement depends on missing request context or unsupported condition semantics.")
        decision: Decision = "conditional" if missing_context and not unsupported else "unsupported"
        return _response(decision, "low", evidence, missing_context, unsupported, explanations, sources)

    if unsupported:
        explanations.append("The supplied policy contains semantics outside the supported evaluator subset.")
        return _response("unsupported", "low", evidence, missing_context, unsupported, explanations, sources)

    if trust_eval is not None and not trust_eval.allows:
        if request.principal is None:
            missing_context.append("principal")
            explanations.append("A trust policy was supplied but no principal was provided.")
            return _response("unresolved", "low", evidence, missing_context, unsupported, explanations, sources)
        explanations.append("The supplied trust policy has no applicable Allow for this principal and request.")
        return _response("implicit_deny", "high", evidence, missing_context, unsupported, explanations, sources)

    if not identity_eval.allows:
        if resource_eval is not None and resource_eval.allows:
            unsupported.append("A resource-policy-only grant requires cross-account and resource-policy context not modeled here.")
            explanations.append("The resource policy matches, but the analyzer will not confirm effective access from a resource policy alone.")
            return _response("unresolved", "low", evidence, missing_context, unsupported, explanations, sources)
        explanations.append("No applicable identity-policy Allow matches this action and resource.")
        return _response("implicit_deny", "high", evidence, missing_context, unsupported, explanations, sources)

    for name, evaluation in constraint_evals:
        if evaluation.unresolved:
            explanations.append(f"The {name} depends on request context that is not fully available.")
            decision = "conditional" if missing_context and not unsupported else "unsupported"
            return _response(decision, "low", evidence, missing_context, unsupported, explanations, sources)
        if not evaluation.allows:
            explanations.append(f"The supplied {name} does not contain an applicable Allow for this request.")
            return _response("implicit_deny", "high", evidence, missing_context, unsupported, explanations, sources)

    explanations.append("An applicable Allow was found and no applicable explicit Deny was found in the supplied policy sources.")
    explanations.append("This is allowed within the evaluated subset; AWS account, organization, session, and service semantics may add constraints.")
    return _response("allowed", "medium", evidence, missing_context, unsupported, explanations, sources)


def _evaluate_policy_list(
    policies: list[dict[str, Any]],
    *,
    source_prefix: str,
    request: PolicyEvaluationRequest,
    unsupported: list[str],
) -> PolicyEvaluation:
    combined = PolicyEvaluation()
    for index, policy in enumerate(policies):
        evaluation = _evaluate_single(policy, source=f"{source_prefix}[{index}]", request=request, unsupported=unsupported)
        combined.allows.extend(evaluation.allows)
        combined.denies.extend(evaluation.denies)
        combined.unresolved.extend(evaluation.unresolved)
    return combined


def _evaluate_single(
    policy: dict[str, Any],
    *,
    source: str,
    request: PolicyEvaluationRequest,
    unsupported: list[str],
) -> PolicyEvaluation:
    _collect_policy_shape_issues(policy, source, unsupported)
    return evaluate_policy(
        policy,
        action=request.action,
        resource=request.resource,
        principal=request.principal if source in {"trust_policy", "resource_policy"} else None,
        context=request.context,
        implicit_resource=source == "trust_policy",
    )


def _collect_policy_shape_issues(policy: Any, source: str, unsupported: list[str]) -> None:
    if not isinstance(policy, dict):
        unsupported.append(f"{source} is not a JSON object.")
        return
    statements = policy.get("Statement", [])
    if not isinstance(statements, (dict, list)):
        unsupported.append(f"{source}.Statement must be an object or array.")
        return
    for index, statement in enumerate(as_list(statements)):
        if not isinstance(statement, dict):
            unsupported.append(f"{source} statement {index} is not an object.")
            continue
        if statement.get("Effect") not in {"Allow", "Deny"}:
            unsupported.append(f"{source} statement {index} has an invalid Effect.")
        if "Action" in statement and "NotAction" in statement:
            unsupported.append(f"{source} statement {index} contains both Action and NotAction.")
        if "Resource" in statement and "NotResource" in statement:
            unsupported.append(f"{source} statement {index} contains both Resource and NotResource.")


def _append_evidence(target: PolicyEvaluationEvidence, evaluation: PolicyEvaluation, source: str) -> None:
    for match in evaluation.allows:
        target.applicable_allow_statements.append(_evidence(source, match))
    for match in evaluation.denies:
        target.applicable_deny_statements.append(_evidence(source, match))
    for match in evaluation.unresolved:
        target.unresolved_statements.append(_evidence(source, match))


def _evidence(source: str, match: StatementMatch) -> StatementEvidence:
    return StatementEvidence(
        source=source,
        statement_index=match.statement_index,
        effect=match.effect,
        reasons=list(match.reasons),
    )


def _collect_unresolved(
    evaluation: PolicyEvaluation,
    missing_context: list[str],
    unsupported: list[str],
) -> None:
    for match in evaluation.unresolved:
        for reason in match.reasons:
            if reason.startswith("Missing context key: "):
                missing_context.append(reason.removeprefix("Missing context key: ").removesuffix("."))
            elif reason not in unsupported:
                unsupported.append(reason)


def _response(
    decision: Decision,
    confidence: Confidence,
    evidence: PolicyEvaluationEvidence,
    missing_context: list[str],
    unsupported: list[str],
    explanations: list[str],
    sources: list[str],
) -> PolicyEvaluationResponse:
    return PolicyEvaluationResponse(
        decision=decision,
        confidence=confidence,
        evidence=evidence,
        missing_context=sorted(set(missing_context)),
        unsupported_semantics=sorted(set(unsupported)),
        explanations=explanations,
        policy_sources_evaluated=sources,
    )
