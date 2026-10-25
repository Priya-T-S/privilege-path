import pytest
from pydantic import ValidationError

from graph_engine import GraphIdentityInput, GraphRoleInput, IAMGraphRequest, build_iam_graph

IDENTITY_ARN = "arn:aws:iam::111122223333:user/alice"
ROLE_ARN = "arn:aws:iam::111122223333:role/BuildRole"


def graph_request(identity_policy):
    return IAMGraphRequest(
        identities=[GraphIdentityInput(
            id="alice",
            arn=IDENTITY_ARN,
            policies=[identity_policy],
        )],
        roles=[GraphRoleInput(
            id="build-role",
            arn=ROLE_ARN,
            trust_policy={"Statement": [{
                "Effect": "Allow",
                "Principal": {"AWS": IDENTITY_ARN},
                "Action": "sts:AssumeRole",
            }]},
        )],
        start_identity="alice",
    )


def allow_identity():
    return {"Statement": [{
        "Effect": "Allow",
        "Action": "sts:AssumeRole",
        "Resource": ROLE_ARN,
    }]}


def test_policy_backed_graph_derives_potential_assume_role_path():
    result = build_iam_graph(graph_request(allow_identity()))

    assert result.analysis_type == "policy_backed_relationship_graph"
    assert result.relationships_analyzed == 1
    assert result.paths_found == 1
    assert result.relationships[0].status == "potential"
    assert result.paths[0].status == "potential"
    assert result.paths[0].steps[0].evidence["candidate"]


def test_policy_backed_graph_marks_conditional_path():
    policy = allow_identity()
    policy["Statement"][0]["Condition"] = {"Bool": {"aws:MultiFactorAuthPresent": "true"}}

    result = build_iam_graph(graph_request(policy))

    assert result.relationships[0].status == "conditional"
    assert result.paths[0].status == "conditional"


def test_policy_backed_graph_marks_relevant_deny_as_blocked():
    policy = allow_identity()
    policy["Statement"].append({
        "Effect": "Deny",
        "Action": "sts:AssumeRole",
        "Resource": ROLE_ARN,
    })

    result = build_iam_graph(graph_request(policy))

    assert result.relationships[0].status == "blocked"
    assert result.paths[0].status == "blocked"


def test_graph_rejects_duplicate_ids_and_unknown_start():
    with pytest.raises(ValidationError):
        IAMGraphRequest(
            identities=[GraphIdentityInput(id="same", arn=IDENTITY_ARN)],
            roles=[GraphRoleInput(
                id="same",
                arn=ROLE_ARN,
                trust_policy={"Statement": []},
            )],
            start_identity="same",
        )

    with pytest.raises(ValidationError):
        IAMGraphRequest(start_identity="missing")
