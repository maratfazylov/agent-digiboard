import asyncio
import os
import re
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from . import external, grill
from .db import J, Problem, claim, db, digest, event, once, transition
from .tools import Key, Text, current, identity, mcp

dist = Path(__file__).resolve().parents[1] / "dist"
transport = mcp.streamable_http_app()


def sweep():
    with db() as c:
        for row in c.execute(
            "select r.id,j.task_id from runs r join jobs j on j.id=r.job_id where active and expires_at<=clock_timestamp()"
        ).fetchall():
            transition(c, row["task_id"], "ready", "Аренда истекла", row["id"])


async def sweep_loop():
    import logging

    while True:
        await asyncio.sleep(15)
        try:
            await asyncio.to_thread(sweep)
        except Exception:
            logging.getLogger(__name__).exception("Lease recovery failed")


@asynccontextmanager
async def lifespan(app):
    keys = [os.environ[x] for x in ("BOARD_PASSWORD", "ASTRA_SECRET", "LUNA_SECRET")]
    if len(set(keys)) != 3 or min(map(len, keys)) < 24:
        raise RuntimeError("Provide three distinct secrets of at least 24 characters")
    if not re.fullmatch("[0-9a-f]{40}", os.environ["BASE_SHA"]):
        raise RuntimeError("Invalid BASE_SHA")
    for path in filter(None, os.getenv("BOARD_PATHS", "").split(",")):
        if not re.fullmatch(r"(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*/)+", path):
            raise RuntimeError(
                "BOARD_PATHS requires relative directories with trailing slash"
            )
    app.state.clients = external.configure(keys)
    async with mcp.session_manager.run(), external.intake.session_manager.run():
        import contextlib

        timer = asyncio.create_task(sweep_loop())
        try:
            yield
        finally:
            timer.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await timer


api = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
api.include_router(external.router)


@api.exception_handler(Problem)
async def error(request, exc):
    return JSONResponse({"detail": exc.code}, status_code=409)


basic = Depends(HTTPBasic())


def user(req: Request, auth: HTTPBasicCredentials = basic):
    if auth.username != "board" or not secrets.compare_digest(
        auth.password, os.environ["BOARD_PASSWORD"]
    ):
        raise HTTPException(401, headers={"WWW-Authenticate": "Basic"})
    if req.method == "POST" and req.headers.get("x-board") != "1":
        raise HTTPException(403)


member = Depends(user)


def bearer(req):
    return (
        req.headers.get("authorization", "").removeprefix("Bearer ")
        if req.headers.get("authorization", "").startswith("Bearer ")
        else ""
    )


class Spec(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, str_max_length=4000
    )
    title: str = Field(min_length=1, max_length=100)
    g: Text
    a: Literal["Astra", "Luna"]
    type: Literal["Исследование", "Реализация"]
    model: Text
    effort: Literal["low", "medium", "high", "xhigh"]
    p: Literal["Высокий", "Обычный"] = "Обычный"
    limit: str = ""
    path: str = ""
    criteria: str = ""
    mode: Literal["Стенд"] = "Стенд"


class Create(BaseModel):
    request_id: Key
    sha: str
    spec: Spec


@api.post("/api/tasks")
def create(body: Create, _=member):
    spec = body.spec
    if body.sha != os.environ["BASE_SHA"]:
        raise Problem("stale_sha")
    paths = os.getenv("BOARD_PATHS", "").split(",")
    if spec.type == "Реализация" and (
        not spec.path or spec.path not in paths or not spec.criteria
    ):
        raise HTTPException(422, "Укажите разрешённый каталог и критерии")
    if spec.type == "Исследование" and (spec.a != "Astra" or spec.path):
        raise HTTPException(422, "Исследование доступно Astra без записи")
    with db() as c:

        def save():
            tid = c.execute(
                "insert into tasks(spec,sha) values(%s,%s) returning id",
                (J(spec.model_dump()), body.sha),
            ).fetchone()["id"]
            stage = (
                "research"
                if spec.type == "Исследование"
                else "implement"
                if spec.a == "Luna"
                else "plan"
            )
            c.execute(
                "insert into jobs(task_id,profile,stage,priority) values(%s,%s,%s,%s)",
                (tid, spec.a.lower(), stage, int(spec.p == "Высокий")),
            )
            event(c, tid, "Создана задача")
            return {"id": tid}

        return once(c, "create", body.request_id, body.model_dump(), save)


def rows(c, tid=None):
    return c.execute(
        """select t.*,(select summary from results where task_id=t.id order by run_id desc limit 1) draft,coalesce((select jsonb_agg(to_char(e.created at time zone 'UTC','HH24:MI:SS')||' · '||e.message order by e.id) from events e where e.task_id=t.id),'[]') history from tasks t where (%s::int is null or t.id=%s) order by t.id desc""",
        (tid, tid),
    ).fetchall()


@api.get("/api/tasks")
def tasks(_=member):
    with db(False) as c:
        return {
            "sha": os.environ["BASE_SHA"],
            "paths": list(filter(None, os.getenv("BOARD_PATHS", "").split(","))),
            "tasks": rows(c),
        }


@api.get("/api/tasks/{tid}")
def task(tid: int, _=member):
    with db(False) as c:
        r = rows(c, tid)
        if not r:
            raise HTTPException(404)
        return r[0]


class Action(BaseModel):
    request_id: Key
    version: int
    action: Literal["cancel", "answer"]
    reply: str = Field(default="", max_length=2000)


@api.post("/api/tasks/{tid}/actions")
def act(tid: int, body: Action, _=member):
    with db() as c:

        def save():
            t = c.execute(
                "select * from tasks where id=%s for update", (tid,)
            ).fetchone()
            if not t:
                raise HTTPException(404)
            if t["version"] != body.version or t["status"] == "cancelled":
                raise HTTPException(409, {"version": t["version"]})
            if body.action == "cancel":
                return transition(c, tid, "cancelled", "Отменено")
            if t["status"] != "needs_input" or not body.reply.strip():
                raise Problem("invalid_input")
            c.execute(
                "update tasks set answers=answers||%s,question=null where id=%s",
                (J([{**t["question"], "reply": body.reply}]), tid),
            )
            return transition(c, tid, "ready", "Ответ · " + body.reply)

        return once(c, f"action:{tid}", body.request_id, body.model_dump(), save)


def batch(after):
    with db(False) as c:
        return c.execute(
            "select id,task_id from events where id>%s order by id limit 100", (after,)
        ).fetchall()


@api.get("/api/events")
async def events(req: Request, _=member):
    cursor = int(req.headers.get("last-event-id", "0"))

    async def stream():
        nonlocal cursor
        yield ": connected\n\n"
        while True:
            items = await asyncio.to_thread(batch, cursor)
            for e in items:
                cursor = e["id"]
                yield f"id: {cursor}\ndata: {e['task_id']}\n\n"
            if len(items) < 100:
                await asyncio.sleep(1)

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


class Claim(BaseModel):
    profile: Literal["astra", "luna"]
    worker_id: Text


@api.post("/internal/jobs/claim")
def acquire(req: Request, body: Claim):
    if not secrets.compare_digest(
        bearer(req), os.environ[body.profile.upper() + "_SECRET"]
    ):
        raise HTTPException(403)
    with db() as c:
        return claim(c, body.profile, body.worker_id) or Response(status_code=204)


@api.post("/internal/runs/{rid}/heartbeat")
def heartbeat(req: Request, rid: int):
    with db() as c:
        r = c.execute(
            """update runs set expires_at=clock_timestamp()+interval '90 seconds' where active and id=%s and lease=%s and expires_at>clock_timestamp() returning expires_at""",
            (rid, digest(bearer(req))),
        ).fetchone()
        if not r:
            raise Problem("stale_run")
        return r


@api.get("/")
def index(_=member):
    return HTMLResponse(
        (dist / "index.html").read_text().replace("<html ", '<html data-server="1" ')
    )


api.mount("/assets", StaticFiles(directory=dist / "assets", check_dir=False))


def check():
    with db(False) as c:
        current(c)


async def app(scope, receive, send):
    if scope["type"] == "http" and scope["path"] == "/external/mcp":
        return await external.serve(api, scope, receive, send)
    if scope["type"] != "http" or scope["path"] != "/mcp":
        return await api(scope, receive, send)
    req = Request(scope)
    token = identity.set(digest(bearer(req)))
    try:
        try:
            await asyncio.to_thread(check)
        except Problem:
            return await JSONResponse({"error": "stale_run"}, status_code=401)(
                scope, receive, send
            )
        await transport(scope, receive, send)
    finally:
        identity.reset(token)


class Finish(BaseModel):
    request_id: Key
    summary: Text


@api.post("/internal/runs/{rid}/finish")
def finish(req: Request, rid: int, body: Finish):
    """Stage an unverified summary for inspection. Never approves a task."""
    with db() as c:
        run = c.execute(
            """select j.task_id,r.active and r.expires_at>clock_timestamp() valid
        from runs r join jobs j on j.id=r.job_id where r.id=%s and r.lease=%s""",
            (rid, digest(bearer(req))),
        ).fetchone()
        if not run:
            raise HTTPException(403)

        def save():
            if not run["valid"]:
                raise Problem("stale_run")
            tid = run["task_id"]
            c.execute(
                "insert into results(run_id,task_id,summary) values(%s,%s,%s)",
                (rid, tid, body.summary),
            )
            return transition(
                c, tid, "review", "Получен черновик, проверка не выполнена", rid
            )

        return once(c, f"finish:{rid}", body.request_id, body.model_dump(), save)


@api.get("/api/grill")
def grill_status(_=member):
    return {"enabled": grill.configured()}


@api.post("/api/grill")
async def interview(body: grill.Input, _=member):
    return await grill.refine(body)
