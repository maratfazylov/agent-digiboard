from contextvars import ContextVar
from typing import Annotated, Any

from mcp.server.fastmcp import FastMCP
from pydantic import Field

from .db import J, Problem, db, event, once, transition

mcp = FastMCP(
    "agent-digiboard",
    stateless_http=True,
    json_response=True,
    streamable_http_path="/mcp",
)
identity = ContextVar("identity")
Key = Annotated[str, Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9._:-]+$")]
Text = Annotated[str, Field(min_length=1, max_length=500, pattern=r"\S")]


def current(c):
    row = c.execute(
        """select r.id as run,j.task_id,j.stage,j.profile,t.spec,t.sha,t.answers,t.progress,t.status,t.version
 from runs r join jobs j on j.id=r.job_id join tasks t on t.id=j.task_id
 where r.token=%s and r.active and r.expires_at>clock_timestamp() and j.status='running'""",
        (identity.get(),),
    ).fetchone()
    if not row:
        raise Problem("stale_run")
    return row


@mcp.tool()
def get_task(task_id: int) -> dict[str, Any]:
    """Прочитать назначенную задачу и ответы человека. Пример task_id=1."""
    with db(False) as c:
        r = current(c)
        if task_id != r["task_id"]:
            raise Problem("scope_denied")
        return r


@mcp.tool()
def report_progress(
    request_id: Key, step: Text, completed: int | None = None, total: int | None = None
) -> dict[str, Any]:
    """Обновить этап не чаще раза в 5 секунд. Пример step='Анализ', completed=1, total=3."""
    with db() as c:
        r = current(c)
        data = {"step": step, "completed": completed, "total": total}

        def save():
            if (completed is None) != (total is None) or (
                total is not None
                and not (1 <= total <= 100000 and 0 <= completed <= total)
            ):
                raise Problem("invalid_input")
            if not c.execute(
                """update runs set last_progress=clock_timestamp() where id=%s and
    (last_progress is null or last_progress<=clock_timestamp()-interval '5 seconds') returning id""",
                (r["run"],),
            ).fetchone():
                raise Problem("limit_reached")
            c.execute(
                "update tasks set progress=%s where id=%s", (J(data), r["task_id"])
            )
            return event(c, r["task_id"], step, r["run"])

        return once(c, str(r["run"]), request_id, {"tool": "progress", **data}, save)


@mcp.tool()
def ask_human(
    request_id: Key,
    question: Text,
    reason: Text,
    options: Annotated[list[Text], Field(max_length=8)],
) -> dict[str, Any]:
    """Задать вопрос и остановить попытку. Пример question='Какой API?', reason='Два варианта', options=['A','B']."""
    with db() as c:
        r = current(c)
        data = {"question": question, "reason": reason, "options": options}

        def save():
            c.execute(
                "update tasks set question=%s where id=%s", (J(data), r["task_id"])
            )
            return transition(c, r["task_id"], "needs_input", question, r["run"])

        return once(c, str(r["run"]), request_id, {"tool": "question", **data}, save)


@mcp.tool()
def get_result(task_id: int) -> dict[str, Any]:
    """Прочитать последний черновик текущей задачи. Пример task_id=1."""
    with db(False) as c:
        r = current(c)
        if task_id != r["task_id"]:
            raise Problem("scope_denied")
        return {
            "draft": c.execute(
                "select run_id,summary from results where task_id=%s order by run_id desc limit 1",
                (task_id,),
            ).fetchone()
        }
