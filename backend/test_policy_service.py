from policy_service import PolicyEvaluationRequest, evaluate_request


ROLE_ARN = "arn:aws:iam::111122223333:role/BuildRole"
IDENTITY_ARN = "arn:aws:iam::111122223333:user/alice"


def allow_policy(action="sts:AssumeRole", resource=ROLE_ARN):
    return {"Statement": [{"Effect": "Allow", "Action": action, "Resource": resource}]}


def test_allowed_result_contains_allow_evidence():
    result = evaluate_request(PolicyEvaluationRequest(
        action="sts:AssumeRole",
        resource=ROLE_ARN,
        identity_policies=[allow_policy()],
    ))

    assert result.decision == "allowed"
    assert result.confidence == "medium"
    assert result.evidence.applicable_allow_statements[0].statement_index == 0
    assert result.evidence.applicable_deny_statements == []


def test_relevant_explicit_deny_wins_over_allow():
    result = evaluate_request(PolicyEvaluationRequest(
        action="sts:AssumeRole",
        resource=ROLE_ARN,
        identity_policies=[
            allow_policy(),
            {"Statement": [{"Effect": "Deny", "Action": "sts:AssumeRole", "Resource": ROLE_ARN}]},
        ],
    ))

    assert result.decision == "explicit_deny"
    assert result.evidence.applicable_deny_statements[0].source == "identity_policy"


def test_unrelated_deny_does_not_block_allow():
    result = evaluate_request(PolicyEvaluationRequest(
        action="sts:AssumeRole",
        resource=ROLE_ARN,
        identity_policies=[
            allow_policy(),
            {"Statement": [{"Effect": "Deny", "Action": "sts:AssumeRole", "Resource": "arn:aws:iam::111122223333:role/OtherRole"}]},
        ],
    ))

    assert result.decision == "allowed"


def test_missing_condition_context_is_conditional():
    policy = allow_policy()
    policy["Statement"][0]["Condition"] = {"Bool": {"aws:MultiFactorAuthPresent": "true"}}

    result = evaluate_request(PolicyEvaluationRequest(
        action="sts:AssumeRole",
        resource=ROLE_ARN,
        identity_policies=[policy],
    ))

    assert result.decision == "conditional"
    assert result.missing_context == ["aws:MultiFactorAuthPresent"]


def test_unsupported_condition_is_reported():
    policy = allow_policy()
    policy["Statement"][0]["Condition"] = {"DateGreaterThan": {"aws:CurrentTime": "2026-01-01T00:00:00Z"}}

    result = evaluate_request(PolicyEvaluationRequest(
        action="sts:AssumeRole",
        resource=ROLE_ARN,
        identity_policies=[policy],
    ))

    assert result.decision == "unsupported"
    assert any("Unsupported condition operator" in item for item in result.unsupported_semantics)


def test_permission_boundary_must_also_allow():
    result = evaluate_request(PolicyEvaluationRequest(
        action="sts:AssumeRole",
        resource=ROLE_ARN,
        identity_policies=[allow_policy()],
        permission_boundary={"Statement": [{"Effect": "Allow", "Action": "s3:GetObject", "Resource": "*"}]},
    ))

    assert result.decision == "implicit_deny"
    assert "permission_boundary" in result.policy_sources_evaluated


def test_trust_policy_requires_matching_principal():
    result = evaluate_request(PolicyEvaluationRequest(
        action="sts:AssumeRole",
        resource=ROLE_ARN,
        principal=IDENTITY_ARN,
        identity_policies=[allow_policy()],
        trust_policy={"Statement": [{"Effect": "Allow", "Principal": {"AWS": IDENTITY_ARN}, "Action": "sts:AssumeRole"}]},
    ))

    assert result.decision == "allowed"


def test_malformed_statement_is_unsupported_not_implicit_allow():
    result = evaluate_request(PolicyEvaluationRequest(
        action="sts:AssumeRole",
        resource=ROLE_ARN,
        identity_policies=[{"Statement": [{"Effect": "Allow", "Action": ["sts:AssumeRole"]}]}],
    ))

    assert result.decision == "implicit_deny"
    assert result.evidence.applicable_allow_statements == []
