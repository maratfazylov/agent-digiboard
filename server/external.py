"""Authenticated intake separate from the per-run MCP surface."""

import json
import os
import re
import secrets
from contextvars import ContextVar
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from mcp.server.fastmcp import FastMCP
from pydantic import BaseModel, Field

from .db import J, Problem, claim, db, digest, event, once
from .tools import Key, Text

router = APIRouter()
source = ContextVar("source")
intake = FastMCP(
    "Board First",
    stateless_http=True,
    json_response=True,
    streamable_http_path="/external/mcp",
)
transport = intake.streamable_http_app()


def configure(reserved):
    clients = json.loads(os.getenv("BOARD_CLIENTS", "{}"))
    seen = set(reserved)
    if not isinstance(clients, dict):
        raise TypeError("Expected BOARD_CLIENTS object")
    for name, key in clients.items():
        if (
            not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,31}", name)
            or name.lower() in {"astra", "luna"}
            or not isinstance(key, str)
            or not key.isascii()
            or len(key) < 24
            or key in seen
        ):
            raise RuntimeError("Invalid external identity or duplicated secret")
        seen.add(key)
    return clients


def authenticate(req):
    for name, secret in req.app.state.clients.items():
        if secrets.compare_digest(
            req.headers.get("authorization", "").encode(), ("Bearer " + secret).encode()
        ):
            return name
    raise HTTPException(401)


async def serve(api, scope, receive, send):
    scope["app"] = api
    try:
        name = authenticate(Request(scope))
    except HTTPException:
        return await JSONResponse({"error": "scope_denied"}, 401)(scope, receive, send)
    token = source.set(name)
    try:
        await transport(scope, receive, send)
    finally:
        source.reset(token)


def info(c, external_id):
    return c.execute(
        """select id task_id,branch,sha,status from tasks where source=%s and external_id=%s""",
        (source.get(), external_id),
    ).fetchone()


@intake.tool()
def find_task(external_id: Key) -> dict[str, Any]:
    """Найти своё поручение по постоянному ID, например issue-42."""
    with db(False) as c:
        return {"task": info(c, external_id)}


@intake.tool()
def create_task(
    request_id: Key,
    external_id: Key,
    title: Text,
    goal: Text,
    criteria: Text,
    path: Text,
) -> dict[str, Any]:
    """Зарегистрировать поручение человека до начала работы. Пример external_id=issue-42, path=tests/."""
    name = source.get()
    if len(title) > 100 or path not in os.getenv("BOARD_PATHS", "").split(","):
        raise Problem("scope_denied")
    spec = {
        "title": title,
        "g": goal,
        "criteria": criteria,
        "path": path,
        "a": name,
        "type": "Реализация",
        "mode": "Стенд",
        "limit": "Без реальных операций, изменений прибыли и лимитов",
    }
    with db() as c:

        def save():
            if info(c, external_id):
                raise Problem("conflict")
            tid = c.execute(
                "insert into tasks(spec,sha,source,external_id) values(%s,%s,%s,%s) returning id",
                (J(spec), os.environ["BASE_SHA"], name, external_id),
            ).fetchone()["id"]
            c.execute("update tasks set branch=%s where id=%s", (f"task/KS-{tid}", tid))
            c.execute(
                "insert into jobs(task_id,profile,stage,priority) values(%s,%s,'implement',0)",
                (tid, "external:" + name),
            )
            event(c, tid, f"{name} · зарегистрировано поручение {external_id}")
            return info(c, external_id)

        return once(
            c,
            "external:" + name,
            request_id,
            {"spec": spec, "external_id": external_id},
            save,
        )


class Target(BaseModel):
    task_id: int = Field(gt=0)
    branch: str
    sha: str


@router.post("/external/claim")
def acquire(req: Request, target: Target):
    name = authenticate(req)
    with db() as c:
        if not c.execute(
            "select 1 from tasks where id=%s and source=%s and branch=%s and sha=%s",
            (target.task_id, name, target.branch, target.sha),
        ).fetchone():
            raise HTTPException(403)
        result = claim(c, "external:" + name, name, target.task_id)
        if not result:
            raise Problem("slot_busy_or_not_ready")
        return result


class Gate(Target):
    paths: list[str] = Field(max_length=1000)


@router.post("/external/check")
def check(req: Request, target: Gate):
    header = req.headers.get("authorization", "")
    if not header.startswith("Bearer "):
        raise HTTPException(401)
    with db(False) as c:
        row = c.execute(
            """select t.spec->>'path' allowed from runs r join jobs j on r.job_id=j.id join tasks t on t.id=j.task_id
        where r.token=%s and r.active and r.expires_at>clock_timestamp() and t.status='running' and t.source is not null
        and t.id=%s and t.branch=%s and t.sha=%s""",
            (digest(header[7:]), target.task_id, target.branch, target.sha),
        ).fetchone()
        if (
            not row
            or row["allowed"] not in os.getenv("BOARD_PATHS", "").split(",")
            or any(
                not p.startswith(row["allowed"])
                or "\\" in p
                or set(p.split("/")) & {"", ".", ".."}
                for p in target.paths
            )
        ):
            raise HTTPException(403)
        return {"allowed": True, "task_id": target.task_id}
