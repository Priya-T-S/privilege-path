
from iam_parser import extract_assume_role_candidates


IDENTITY_ARN = "arn:aws:iam::111122223333:user/alice"
ROLE_ARN = "arn:aws:iam::111122223333:role/BuildRole"


def make_identity(resource=ROLE_ARN, action="sts:AssumeRole"):
    return {
        "id": "alice",
        "arn": IDENTITY_ARN,
        "policies": [{
            "Version": "2012-10-17",
            "Statement": [{
                "Effect": "Allow",
                "Action": action,
                "Resource": resource,
            }],
        }],
    }


def make_role(principal=IDENTITY_ARN):
    return {
        "id": "build-role",
        "arn": ROLE_ARN,
        "trust_policy": {
            "Version": "2012-10-17",
            "Statement": [{
                "Effect": "Allow",
                "Principal": {"AWS": principal},
                "Action": "sts:AssumeRole",
            }],
        },
    }


def test_exact_role_resource_creates_candidate():
    result = extract_assume_role_candidates(
        make_identity(),
        make_role(),
    )

    assert len(result) == 1
    assert result[0]["from_id"] == "alice"
    assert result[0]["to_id"] == "build-role"
    assert result[0]["status"] == "candidate"


def test_wildcard_resource_matches_role():
    result = extract_assume_role_candidates(
        make_identity(
            resource="arn:aws:iam::111122223333:role/Build*"
        ),
        make_role(),
    )

    assert len(result) == 1


def test_unmatched_resource_creates_no_candidate():
    result = extract_assume_role_candidates(
        make_identity(
            resource="arn:aws:iam::111122223333:role/OtherRole"
        ),
        make_role(),
    )

    assert result == []


def test_wrong_trusted_principal_creates_no_candidate():
    result = extract_assume_role_candidates(
        make_identity(),
        make_role(
            principal="arn:aws:iam::111122223333:user/bob"
        ),
    )

    assert result == []


def test_wrong_action_creates_no_candidate():
    result = extract_assume_role_candidates(
        make_identity(action="s3:GetObject"),
        make_role(),
    )

    assert result == []


def test_conditional_allow_is_flagged_for_review():
    identity = make_identity()
    identity["policies"][0]["Statement"][0]["Condition"] = {
        "Bool": {
            "aws:MultiFactorAuthPresent": "true"
        }
    }

    result = extract_assume_role_candidates(
        identity,
        make_role(),
    )

    assert len(result) == 1
    assert result[0]["status"] == "requires_policy_evaluation"


def test_unrelated_identity_deny_does_not_block_candidate():
    identity = make_identity()
    identity["policies"].append({
        "Statement": [{
            "Effect": "Deny",
            "Action": "sts:AssumeRole",
            "Resource": "arn:aws:iam::111122223333:role/OtherRole",
        }]
    })

    result = extract_assume_role_candidates(identity, make_role())

    assert result[0]["status"] == "candidate"
    assert result[0]["evidence"]["identity_deny_statements"] == []


def test_relevant_identity_deny_blocks_candidate():
    identity = make_identity()
    identity["policies"].append({
        "Statement": [{
            "Effect": "Deny",
            "Action": "sts:AssumeRole",
            "Resource": ROLE_ARN,
        }]
    })

    result = extract_assume_role_candidates(identity, make_role())

    assert result[0]["status"] == "blocked_by_explicit_deny"
    assert result[0]["evidence"]["identity_deny_statements"] == [0]


def test_unrelated_trust_deny_does_not_block_candidate():
    role = make_role()
    role["trust_policy"]["Statement"].append({
        "Effect": "Deny",
        "Principal": {"AWS": "arn:aws:iam::111122223333:user/bob"},
        "Action": "sts:AssumeRole",
    })

    result = extract_assume_role_candidates(make_identity(), role)

    assert result[0]["status"] == "candidate"
    assert result[0]["evidence"]["trust_deny_statements"] == []


def test_relevant_trust_deny_blocks_candidate():
    role = make_role()
    role["trust_policy"]["Statement"].append({
        "Effect": "Deny",
        "Principal": {"AWS": IDENTITY_ARN},
        "Action": "sts:AssumeRole",
    })

    result = extract_assume_role_candidates(make_identity(), role)

    assert result[0]["status"] == "blocked_by_explicit_deny"
    assert result[0]["evidence"]["trust_deny_statements"] == [1]


def test_action_wildcards_are_case_insensitive():
    result = extract_assume_role_candidates(
        make_identity(action="STS:*") ,
        make_role(),
    )

    assert result[0]["status"] == "candidate"


def test_condition_with_context_can_be_resolved():
    identity = make_identity()
    identity["policies"][0]["Statement"][0]["Condition"] = {
        "Bool": {"aws:MultiFactorAuthPresent": "true"}
    }

    result = extract_assume_role_candidates(
        identity,
        make_role(),
        context={"aws:MultiFactorAuthPresent": "true"},
    )

    assert result[0]["status"] == "candidate"
    assert result[0]["evidence"]["unresolved_statements"] == []
