"""Policy-backed graph construction for supported IAM relationships."""

from __future__ import annotations

from typing import Any, Literal

import networkx as nx
from pydantic import BaseModel, Field, model_validator

from iam_parser import extract_assume_role_candidates


GraphNodeType = Literal["user", "role", "group", "resource", "account"]
PathStatus = Literal["potential", "conditional", "blocked", "unresolved"]


class GraphIdentityInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    arn: str = Field(..., min_length=1, max_length=2048)
    name: str | None = Field(default=None, max_length=256)
    type: Literal["user", "role", "group"] = "user"
    policies: list[dict[str, Any]] = Field(default_factory=list, max_length=100)
    sensitive: bool = False


class GraphRoleInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    arn: str = Field(..., min_length=1, max_length=2048)
    name: str | None = Field(default=None, max_length=256)
    trust_policy: dict[str, Any]
    sensitive: bool = True


class GraphResourceInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    name: str = Field(..., min_length=1, max_length=256)
    arn: str | None = Field(default=None, max_length=2048)
    type: GraphNodeType = "resource"
    sensitive: bool = True


class IAMGraphRequest(BaseModel):
    identities: list[GraphIdentityInput] = Field(default_factory=list, max_length=500)
    roles: list[GraphRoleInput] = Field(default_factory=list, max_length=500)
    resources: list[GraphResourceInput] = Field(default_factory=list, max_length=500)
    start_identity: str = Field(..., min_length=1, max_length=128)
    max_depth: int = Field(default=5, ge=1, le=8)
    max_paths: int = Field(default=100, ge=1, le=100)

    @model_validator(mode="after")
    def validate_graph_size(self) -> "IAMGraphRequest":
        all_ids = [item.id for item in [*self.identities, *self.roles, *self.resources]]
        if len(all_ids) != len(set(all_ids)):
            raise ValueError("Graph node IDs must be unique.")
        if self.start_identity not in set(all_ids):
            raise ValueError("Starting identity does not exist in the graph input.")
        return self


class GraphNode(BaseModel):
    id: str
    name: str
    arn: str | None = None
    type: GraphNodeType
    sensitive: bool = False


class GraphEdge(BaseModel):
    from_id: str
    to_id: str
    relationship: str
    status: PathStatus
    evidence: dict[str, Any]


class GraphPath(BaseModel):
    path: list[str]
    steps: list[GraphEdge]
    target: str
    status: PathStatus
    note: str


class IAMGraphResponse(BaseModel):
    start_identity: str
    nodes_analyzed: int
    relationships_analyzed: int
    paths_found: int
    nodes: list[GraphNode]
    relationships: list[GraphEdge]
    paths: list[GraphPath]
    analysis_type: Literal["policy_backed_relationship_graph"]
    limitations: list[str]


def build_iam_graph(request: IAMGraphRequest) -> IAMGraphResponse:
    graph = nx.DiGraph()
    node_models: dict[str, GraphNode] = {}

    for identity in request.identities:
        node = GraphNode(
            id=identity.id,
            name=identity.name or identity.id,
            arn=identity.arn,
            type=identity.type,
            sensitive=identity.sensitive,
        )
        node_models[node.id] = node
        graph.add_node(node.id, **node.model_dump())

    for role in request.roles:
        node = GraphNode(
            id=role.id,
            name=role.name or role.id,
            arn=role.arn,
            type="role",
            sensitive=role.sensitive,
        )
        node_models[node.id] = node
        graph.add_node(node.id, **node.model_dump())

    for resource in request.resources:
        node = GraphNode(**resource.model_dump())
        node_models[node.id] = node
        graph.add_node(node.id, **node.model_dump())

    edges: list[GraphEdge] = []
    roles_by_id = {role.id: role for role in request.roles}
    for identity in request.identities:
        for role in request.roles:
            candidates = extract_assume_role_candidates(identity.model_dump(), role.model_dump())
            for candidate in candidates:
                status = _edge_status(candidate.get("status"))
                edge = GraphEdge(
                    from_id=identity.id,
                    to_id=role.id,
                    relationship="can_assume_role",
                    status=status,
                    evidence={
                        "candidate": candidate.get("evidence", {}),
                        "warnings": candidate.get("warnings", []),
                    },
                )
                graph.add_edge(identity.id, role.id, edge=edge.model_dump())
                edges.append(edge)

    targets = [node_id for node_id, attrs in graph.nodes(data=True) if attrs.get("sensitive") and node_id != request.start_identity]
    paths: list[GraphPath] = []
    for target in targets:
        if len(paths) >= request.max_paths:
            break
        try:
            simple_paths = nx.all_simple_paths(
                graph,
                source=request.start_identity,
                target=target,
                cutoff=request.max_depth,
            )
            for node_path in simple_paths:
                if len(paths) >= request.max_paths:
                    break
                step_edges = [graph.edges[source, destination]["edge"] for source, destination in zip(node_path, node_path[1:])]
                path_status = _path_status(step_edges)
                paths.append(GraphPath(
                    path=node_path,
                    steps=[GraphEdge(**edge) for edge in step_edges],
                    target=target,
                    status=path_status,
                    note="Policy-backed relationship connectivity is not proof of effective AWS access or exploitability.",
                ))
        except nx.NetworkXError:
            continue

    return IAMGraphResponse(
        start_identity=request.start_identity,
        nodes_analyzed=graph.number_of_nodes(),
        relationships_analyzed=graph.number_of_edges(),
        paths_found=len(paths),
        nodes=list(node_models.values()),
        relationships=edges,
        paths=paths,
        analysis_type="policy_backed_relationship_graph",
        limitations=[
            "Graph edges cover supported AssumeRole identity/trust relationships only.",
            "Permission boundaries, SCPs, session policies, resource policies, and service-specific side effects are not fully evaluated in path status.",
            "No exploit path is executed; every path remains potential, conditional, blocked, or unresolved.",
        ],
    )


def _edge_status(status: str | None) -> PathStatus:
    if status == "blocked_by_explicit_deny":
        return "blocked"
    if status == "requires_policy_evaluation":
        return "conditional"
    return "potential"


def _path_status(edges: list[dict[str, Any]]) -> PathStatus:
    statuses = {edge["status"] for edge in edges}
    if "blocked" in statuses:
        return "blocked"
    if "conditional" in statuses:
        return "conditional"
    if "unresolved" in statuses:
        return "unresolved"
    return "potential"
