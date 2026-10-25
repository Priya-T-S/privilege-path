"""Authenticated auth and workspace-scoped persistence routes.

Every persisted query below filters by ``membership.workspace_id`` (resolved
from an authenticated membership), never by a client-supplied value alone.
Findings and attack paths have no workspace column, so they are always joined
through their parent ``Scan``.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from auth_dependencies import auth_unavailable, get_current_user, get_workspace_membership, require_workspace_role
from auth_service import AuthConfigurationError, AuthResult, LoginRequest, RegisterRequest, login_user, register_user
from db import get_db
from graph_engine import IAMGraphRequest
from models import (
    AttackPath,
    AuditEvent,
    Finding,
    Identity,
    PolicyDocument,
    Resource,
    Role,
    Scan,
    User,
    Workspace,
    WorkspaceMembership,
)
from scan_service import ImportedPolicy, ScanImportRequest, ScanImportResult, persist_scan

auth_router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
workspace_router = APIRouter(prefix="/api/v1/workspaces", tags=["workspaces"])

MAX_PAGE_SIZE = 200


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


# ---------- Authentication ----------


@auth_router.post("/register", response_model=AuthResult, status_code=status.HTTP_201_CREATED)
def register(request: RegisterRequest, session: Session = Depends(get_db)) -> AuthResult:
    try:
        return register_user(session, request)
    except AuthConfigurationError as error:
        raise auth_unavailable() from error
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error


@auth_router.post("/login", response_model=AuthResult)
def login(request: LoginRequest, session: Session = Depends(get_db)) -> AuthResult:
    try:
        result = login_user(session, request)
    except AuthConfigurationError as error:
        raise auth_unavailable() from error
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from error
    session.add(AuditEvent(workspace_id=result.workspace_id, actor_user_id=result.user_id, event_type="auth.login", event_metadata={}))
    session.commit()
    return result


@auth_router.get("/me")
def me(user: User = Depends(get_current_user), session: Session = Depends(get_db)) -> dict[str, Any]:
    rows = session.execute(
        select(WorkspaceMembership, Workspace)
        .join(Workspace, Workspace.id == WorkspaceMembership.workspace_id)
        .where(WorkspaceMembership.user_id == user.id)
        .order_by(WorkspaceMembership.created_at, WorkspaceMembership.id)
    ).all()
    return {
        "id": user.id,
        "email": user.email,
        "workspaces": [
            {"workspace_id": workspace.id, "name": workspace.name, "role": membership.role}
            for membership, workspace in rows
        ],
    }


# ---------- Workspace-scoped persistence ----------


class WorkspaceScanRequest(BaseModel):
    """Scan body for authenticated routes; the workspace comes from the verified path membership."""

    policies: list[ImportedPolicy] = Field(..., min_length=1, max_length=100)
    graph: IAMGraphRequest | None = None
    source: Literal["import"] = "import"


@workspace_router.get("/{workspace_id}")
def get_workspace(membership: WorkspaceMembership = Depends(get_workspace_membership), session: Session = Depends(get_db)) -> dict[str, Any]:
    workspace = session.get(Workspace, membership.workspace_id)
    return {"id": workspace.id, "name": workspace.name, "role": membership.role, "created_at": _iso(workspace.created_at)}


@workspace_router.get("/{workspace_id}/summary")
def get_summary(membership: WorkspaceMembership = Depends(get_workspace_membership), session: Session = Depends(get_db)) -> dict[str, Any]:
    """Aggregate counts for the dashboard; severity and path breakdowns describe the latest scan only."""
    workspace_id = membership.workspace_id
    scan_count = session.scalar(select(func.count()).select_from(Scan).where(Scan.workspace_id == workspace_id))
    policy_count = session.scalar(select(func.count()).select_from(PolicyDocument).where(PolicyDocument.workspace_id == workspace_id))
    latest = session.scalar(select(Scan).where(Scan.workspace_id == workspace_id).order_by(Scan.created_at.desc(), Scan.id.desc()).limit(1))

    severity: dict[str, int] = {}
    path_status: dict[str, int] = {}
    if latest is not None:
        severity = dict(session.execute(
            select(Finding.severity, func.count()).join(Scan, Scan.id == Finding.scan_id)
            .where(Scan.workspace_id == workspace_id, Finding.scan_id == latest.id).group_by(Finding.severity)
        ).all())
        path_status = dict(session.execute(
            select(AttackPath.status, func.count()).join(Scan, Scan.id == AttackPath.scan_id)
            .where(Scan.workspace_id == workspace_id, AttackPath.scan_id == latest.id).group_by(AttackPath.status)
        ).all())

    return {
        "scan_count": scan_count,
        "policy_document_count": policy_count,
        "latest_scan": _scan_dict(latest) if latest is not None else None,
        "latest_severity_counts": severity,
        "latest_path_status_counts": path_status,
    }


@workspace_router.post("/{workspace_id}/scans", response_model=ScanImportResult, status_code=status.HTTP_201_CREATED)
def create_scan(
    request: WorkspaceScanRequest,
    membership: WorkspaceMembership = Depends(require_workspace_role("analyst")),
    session: Session = Depends(get_db),
) -> ScanImportResult:
    scan_request = ScanImportRequest(
        workspace_id=membership.workspace_id,
        policies=request.policies,
        graph=request.graph,
        source=request.source,
    )
    try:
        return persist_scan(session, scan_request, actor_user_id=membership.user_id)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from error


@workspace_router.get("/{workspace_id}/scans")
def list_scans(
    membership: WorkspaceMembership = Depends(get_workspace_membership),
    session: Session = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    scope = Scan.workspace_id == membership.workspace_id
    total = session.scalar(select(func.count()).select_from(Scan).where(scope))
    scans = session.scalars(select(Scan).where(scope).order_by(Scan.created_at.desc(), Scan.id).limit(limit).offset(offset)).all()
    return {"total": total, "limit": limit, "offset": offset, "scans": [_scan_dict(scan) for scan in scans]}


@workspace_router.get("/{workspace_id}/scans/{scan_id}")
def get_scan(
    scan_id: str,
    membership: WorkspaceMembership = Depends(get_workspace_membership),
    session: Session = Depends(get_db),
) -> dict[str, Any]:
    scan = session.scalar(select(Scan).where(Scan.id == scan_id, Scan.workspace_id == membership.workspace_id))
    if scan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found.")
    return _scan_dict(scan)


@workspace_router.get("/{workspace_id}/findings")
def list_findings(
    membership: WorkspaceMembership = Depends(get_workspace_membership),
    session: Session = Depends(get_db),
    scan_id: str | None = Query(default=None, max_length=36),
    severity: str | None = Query(default=None, max_length=24),
    limit: int = Query(default=100, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    filters = [Scan.workspace_id == membership.workspace_id]
    if scan_id is not None:
        filters.append(Finding.scan_id == scan_id)
    if severity is not None:
        filters.append(Finding.severity == severity)
    base = select(Finding).join(Scan, Scan.id == Finding.scan_id).where(*filters)
    total = session.scalar(select(func.count()).select_from(base.subquery()))
    findings = session.scalars(base.order_by(Finding.created_at.desc(), Finding.id).limit(limit).offset(offset)).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "findings": [
            {
                "id": finding.id,
                "scan_id": finding.scan_id,
                "rule_id": finding.rule_id,
                "severity": finding.severity,
                "title": finding.title,
                "status": finding.status,
                "evidence": finding.evidence,
                "created_at": _iso(finding.created_at),
            }
            for finding in findings
        ],
    }


@workspace_router.get("/{workspace_id}/attack-paths")
def list_attack_paths(
    membership: WorkspaceMembership = Depends(get_workspace_membership),
    session: Session = Depends(get_db),
    scan_id: str | None = Query(default=None, max_length=36),
    limit: int = Query(default=50, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    filters = [Scan.workspace_id == membership.workspace_id]
    if scan_id is not None:
        filters.append(AttackPath.scan_id == scan_id)
    base = select(AttackPath).join(Scan, Scan.id == AttackPath.scan_id).where(*filters)
    total = session.scalar(select(func.count()).select_from(base.subquery()))
    paths = session.scalars(
        base.options(selectinload(AttackPath.steps)).order_by(AttackPath.created_at.desc(), AttackPath.id).limit(limit).offset(offset)
    ).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "attack_paths": [
            {
                "id": path.id,
                "scan_id": path.scan_id,
                "status": path.status,
                "target_id": path.target_id,
                "explanation": path.explanation,
                "evidence": path.evidence,
                "steps": [
                    {
                        "order": step.step_order,
                        "from_id": step.from_id,
                        "to_id": step.to_id,
                        "relationship": step.relationship,
                        "status": step.status,
                        "evidence": step.evidence,
                    }
                    for step in sorted(path.steps, key=lambda item: item.step_order)
                ],
                "created_at": _iso(path.created_at),
            }
            for path in paths
        ],
    }


@workspace_router.get("/{workspace_id}/inventory")
def get_inventory(
    membership: WorkspaceMembership = Depends(get_workspace_membership),
    session: Session = Depends(get_db),
    limit: int = Query(default=100, ge=1, le=MAX_PAGE_SIZE),
) -> dict[str, Any]:
    workspace_id = membership.workspace_id
    policies = session.scalars(
        select(PolicyDocument).where(PolicyDocument.workspace_id == workspace_id).order_by(PolicyDocument.created_at.desc(), PolicyDocument.id).limit(limit)
    ).all()
    identities = session.scalars(select(Identity).where(Identity.workspace_id == workspace_id).order_by(Identity.name).limit(limit)).all()
    roles = session.scalars(select(Role).where(Role.workspace_id == workspace_id).order_by(Role.name).limit(limit)).all()
    resources = session.scalars(select(Resource).where(Resource.workspace_id == workspace_id).order_by(Resource.name).limit(limit)).all()
    return {
        "policy_documents": [
            {"id": p.id, "name": p.name, "sha256": p.sha256, "source": p.source, "created_at": _iso(p.created_at)} for p in policies
        ],
        "identities": [{"id": i.id, "arn": i.arn, "name": i.name, "type": i.type, "sensitive": i.sensitive} for i in identities],
        "roles": [{"id": r.id, "arn": r.arn, "name": r.name, "sensitive": r.sensitive} for r in roles],
        "resources": [{"id": r.id, "arn": r.arn, "name": r.name, "type": r.type, "sensitive": r.sensitive} for r in resources],
        "limit": limit,
    }


@workspace_router.get("/{workspace_id}/audit-events")
def list_audit_events(
    membership: WorkspaceMembership = Depends(require_workspace_role("admin")),
    session: Session = Depends(get_db),
    limit: int = Query(default=100, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    scope = AuditEvent.workspace_id == membership.workspace_id
    total = session.scalar(select(func.count()).select_from(AuditEvent).where(scope))
    events = session.scalars(
        select(AuditEvent).where(scope).order_by(AuditEvent.created_at.desc(), AuditEvent.id).limit(limit).offset(offset)
    ).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "audit_events": [
            {
                "id": event.id,
                "event_type": event.event_type,
                "actor_user_id": event.actor_user_id,
                "metadata": event.event_metadata,
                "created_at": _iso(event.created_at),
            }
            for event in events
        ],
    }


def _scan_dict(scan: Scan) -> dict[str, Any]:
    return {
        "id": scan.id,
        "status": scan.status,
        "source": scan.source,
        "summary": scan.summary,
        "created_at": _iso(scan.created_at),
    }
