"""Deterministic static policy analysis rules shared by API and scan services."""

from __future__ import annotations

from typing import Any


def analyze_policy(policy: dict[str, Any]) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []
    statements = policy.get("Statement", [])
    if isinstance(statements, dict):
        statements = [statements]

    for index, statement in enumerate(statements):
        if not isinstance(statement, dict) or statement.get("Effect") != "Allow":
            continue

        actions = statement.get("Action", [])
        resources = statement.get("Resource", [])
        if isinstance(actions, str):
            actions = [actions]
        if isinstance(resources, str):
            resources = [resources]
        if not isinstance(actions, list) or not isinstance(resources, list):
            continue

        wildcard_action = "*" in actions or any(
            isinstance(action, str) and action.endswith(":*") for action in actions
        )
        wildcard_resource = "*" in resources
        if wildcard_action:
            findings.append({
                "rule_id": "IAM-001",
                "severity": "high",
                "title": "Broad action permissions",
                "evidence": f"Statement {index + 1} grants a wildcard action or service-wide actions.",
            })
        if wildcard_resource:
            findings.append({
                "rule_id": "IAM-002",
                "severity": "medium",
                "title": "Wildcard resource scope",
                "evidence": f"Statement {index + 1} applies to all resources according to its Resource field.",
            })

    return findings
