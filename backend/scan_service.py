"""Workspace-scoped scan persistence built on the deterministic analysis engines."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from analysis_service import analyze_policy
from graph_engine import IAMGraphRequest, build_iam_graph
from models import AttackPath, AttackPathStep, AuditEvent, Finding, PolicyDocument, Scan, Workspace

# Well above AWS's largest managed-policy size (6,144 characters) while bounding storage and analysis cost.
MAX_POLICY_DOCUMENT_BYTES = 64 * 1024


def canonical_policy_json(document: dict[str, Any]) -> str:
    return json.dumps(document, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


class ImportedPolicy(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    document: dict[str, Any]

    @field_validator("document")
    @classmethod
    def validate_document(cls, document: dict[str, Any]) -> dict[str, Any]:
        if len(canonical_policy_json(document)) > MAX_POLICY_DOCUMENT_BYTES:
            raise ValueError(f"Policy document exceeds {MAX_POLICY_DOCUMENT_BYTES} bytes.")
        statements = document.get("Statement")
        if not isinstance(statements, (dict, list)) or not statements:
            raise ValueError("Policy document must contain a non-empty Statement object or list.")
        return document


class ScanImportRequest(BaseModel):
    workspace_id: str = Field(..., min_length=1, max_length=36)
    policies: list[ImportedPolicy] = Field(..., min_length=1, max_length=100)
    graph: IAMGraphRequest | None = None
    source: str = Field(default="import", min_length=1, max_length=32)


class ScanImportResult(BaseModel):
    scan_id: str
    policy_document_ids: list[str]
    finding_count: int
    path_count: int
    summary: dict[str, Any]


def persist_scan(session: Session, request: ScanImportRequest, actor_user_id: str | None = None) -> ScanImportResult:
    """Persist one complete scan atomically; callers own session lifecycle.

    Callers exposing this over the API must verify workspace membership first.
    """
    workspace = session.get(Workspace, request.workspace_id)
    if workspace is None:
        raise ValueError("Workspace does not exist.")

    policy_ids: list[str] = []
    finding_count = 0
    path_count = 0
    summary: dict[str, Any] = {"source": request.source, "policy_count": len(request.policies)}

    try:
        scan = Scan(workspace_id=request.workspace_id, source=request.source, status="running", summary=dict(summary))
        session.add(scan)
        session.flush()

        for imported in request.policies:
            canonical = canonical_policy_json(imported.document)
            digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
            policy = PolicyDocument(
                workspace_id=request.workspace_id,
                name=imported.name,
                sha256=digest,
                document=imported.document,
                source=request.source,
            )
            session.add(policy)
            session.flush()
            policy_ids.append(policy.id)

            for finding in analyze_policy(imported.document):
                session.add(Finding(
                    scan_id=scan.id,
                    rule_id=finding["rule_id"],
                    severity=finding["severity"],
                    title=finding["title"],
                    status="potential",
                    evidence={"policy_document_id": policy.id, "policy_name": imported.name, "detail": finding["evidence"]},
                ))
                finding_count += 1

        if request.graph is not None:
            graph_result = build_iam_graph(request.graph)
            path_count = graph_result.paths_found
            summary["graph"] = {
                "nodes_analyzed": graph_result.nodes_analyzed,
                "relationships_analyzed": graph_result.relationships_analyzed,
                "paths_found": graph_result.paths_found,
                "analysis_type": graph_result.analysis_type,
            }
            for path in graph_result.paths:
                attack_path = AttackPath(
                    scan_id=scan.id,
                    status=path.status,
                    target_id=path.target,
                    explanation=path.note,
                    evidence={"path": path.path},
                )
                session.add(attack_path)
                session.flush()
                for index, step in enumerate(path.steps):
                    session.add(AttackPathStep(
                        path_id=attack_path.id,
                        step_order=index,
                        from_id=step.from_id,
                        to_id=step.to_id,
                        relationship=step.relationship,
                        status=step.status,
                        evidence=step.evidence,
                    ))

        summary.update({"finding_count": finding_count, "path_count": path_count})
        scan.status = "completed"
        # Assign a new dict: SQLAlchemy does not track in-place mutation of JSON columns.
        scan.summary = dict(summary)
        session.add(AuditEvent(
            workspace_id=request.workspace_id,
            actor_user_id=actor_user_id,
            event_type="scan.created",
            event_metadata={"scan_id": scan.id, "policy_count": len(policy_ids), "finding_count": finding_count, "path_count": path_count},
        ))
        session.commit()
        return ScanImportResult(
            scan_id=scan.id,
            policy_document_ids=policy_ids,
            finding_count=finding_count,
            path_count=path_count,
            summary=summary,
        )
    except Exception:
        session.rollback()
        raise
