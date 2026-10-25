
from fastapi import FastAPI
from pydantic import BaseModel, Field
from typing import Any
import networkx as nx
from analysis_service import analyze_policy
from iam_parser import extract_assume_role_candidates
from graph_engine import IAMGraphRequest, IAMGraphResponse, build_iam_graph
from policy_service import (
    PolicyEvaluationRequest,
    PolicyEvaluationResponse,
    evaluate_request,
)

from fastapi import HTTPException
from typing import Literal
from api_routes import auth_router, workspace_router
app = FastAPI(
    title="PrivilegePath API",
    description="Identity and Access Risk Analyzer",
    version="0.1.0",
)
app.include_router(auth_router)
app.include_router(workspace_router)


class PolicyRequest(BaseModel):
    policy: dict[str, Any] = Field(
        ...,
        description="An IAM-style JSON policy document",
    )


@app.get("/health")
def health():
    return {"status": "ok", "service": "PrivilegePath"}


@app.post("/api/v1/analyze")
def analyze(request: PolicyRequest):
    findings = analyze_policy(request.policy)

    return {
        "finding_count": len(findings),
        "findings": findings,
        "note": (
            "Initial rule-based prototype. "
            "This is not a complete AWS IAM policy evaluator."
        ),
    }


@app.post("/api/v1/iam/evaluate", response_model=PolicyEvaluationResponse)
def evaluate_iam_policy(request: PolicyEvaluationRequest):
    """Evaluate the supported IAM policy subset with structured evidence."""
    return evaluate_request(request)


# ---------- Privilege Path Analysis ----------

class IdentityNode(BaseModel):
    id: str
    name: str
    type: Literal["user", "role", "group", "resource"]
    sensitive: bool = False


class PermissionRelationship(BaseModel):
    from_id: str
    to_id: str
    relationship: str
    evidence: str


class PathAnalysisRequest(BaseModel):
    identities: list[IdentityNode]
    relationships: list[PermissionRelationship]
    start_identity: str
    max_depth: int = Field(default=5, ge=1, le=8)


@app.post("/api/v1/paths")
def analyze_paths(request: PathAnalysisRequest):
    # Build a directed graph.
    graph = nx.DiGraph()

    # Reject duplicate identity IDs.
    identity_ids = [identity.id for identity in request.identities]

    if len(identity_ids) != len(set(identity_ids)):
        raise HTTPException(
            status_code=400,
            detail="Duplicate identity IDs are not allowed.",
        )

    # Add identities and resources as graph nodes.
    for identity in request.identities:
        graph.add_node(
            identity.id,
            name=identity.name,
            type=identity.type,
            sensitive=identity.sensitive,
        )

    if request.start_identity not in graph:
        raise HTTPException(
            status_code=400,
            detail="Starting identity does not exist.",
        )

    # Add explicitly supplied permission relationships.
    for relationship in request.relationships:
        if (
            relationship.from_id not in graph
            or relationship.to_id not in graph
        ):
            raise HTTPException(
                status_code=400,
                detail=(
                    "A relationship references an unknown identity."
                ),
            )

        graph.add_edge(
            relationship.from_id,
            relationship.to_id,
            relationship=relationship.relationship,
            evidence=relationship.evidence,
        )

    start = request.start_identity

    targets = [
        node
        for node, attributes in graph.nodes(data=True)
        if attributes.get("sensitive", False) and node != start
    ]

    results = []

    # Search for simple paths to sensitive nodes.
    for target in targets:
        try:
            paths = nx.all_simple_paths(
                graph,
                source=start,
                target=target,
                cutoff=request.max_depth,
            )

            for path in paths:
                steps = []

                for source, destination in zip(
                    path, path[1:]
                ):
                    edge = graph.edges[source, destination]

                    steps.append({
                        "from": source,
                        "from_name": graph.nodes[source]["name"],
                        "to": destination,
                        "to_name": graph.nodes[destination]["name"],
                        "relationship": edge["relationship"],
                        "evidence": edge["evidence"],
                    })

                results.append({
                    "path": [
                        {
                            "id": node,
                            "name": graph.nodes[node]["name"],
                            "type": graph.nodes[node]["type"],
                        }
                        for node in path
                    ],
                    "steps": steps,
                    "target": target,
                    "status": "potential_path",
                    "note": (
                        "Graph connectivity does not prove "
                        "effective AWS access or exploitability."
                    ),
                })

                # Keep response size bounded.
                if len(results) >= 100:
                    break

        except nx.NodeNotFound:
            continue

        if len(results) >= 100:
            break

    return {
        "start_identity": start,
        "nodes_analyzed": graph.number_of_nodes(),
        "relationships_analyzed": graph.number_of_edges(),
        "paths_found": len(results),
        "paths": results,
        "analysis_type": "relationship_graph",
    }


@app.post("/api/v1/iam/graph", response_model=IAMGraphResponse)
def analyze_iam_graph(request: IAMGraphRequest):
    """Build bounded relationship paths directly from supplied IAM documents."""
    return build_iam_graph(request)


class IAMIdentityInput(BaseModel):
    id: str
    arn: str
    policies: list[dict[str, Any]] = Field(default_factory=list)


class IAMRoleInput(BaseModel):
    id: str
    arn: str
    trust_policy: dict[str, Any]


class IAMRelationshipRequest(BaseModel):
    identities: list[IAMIdentityInput]
    roles: list[IAMRoleInput]


@app.post("/api/v1/iam/relationships")
def derive_iam_relationships(request: IAMRelationshipRequest):
    relationships = []

    for identity in request.identities:
        for role in request.roles:
            candidates = extract_assume_role_candidates(
                identity.model_dump(),
                role.model_dump(),
            )
            relationships.extend(candidates)

    return {
        "identities_analyzed": len(request.identities),
        "roles_analyzed": len(request.roles),
        "relationships_found": len(relationships),
        "relationships": relationships,
        "note": (
            "These are candidate relationships, not proof of "
            "effective AWS access. Review warnings and limitations."
        ),
    }
