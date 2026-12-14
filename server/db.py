import hashlib
import os
from contextlib import contextmanager
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb as J


class Problem(Exception):
    def __init__(self, code):
        self.code = code
        super().__init__(code)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


@contextmanager
def db(write=True):
    with psycopg.connect(os.environ["BOARD_DSN"], row_factory=dict_row) as conn:
        if write:
            # Serialize short transitions for the two slots, including event ID allocation.
            conn.execute("select pg_advisory_xact_lock(4258201)")
        yield conn


def migrate():
    with db() as c:
        c.execute(Path(__file__).with_name("001.sql").read_text())
        c.execute(Path(__file__).with_name("002.sql").read_text())


def once(c, scope, key, data, action):
    row = c.execute(
        "select * from operation_keys where scope=%s and key=%s", (scope, key)
    ).fetchone()
    if row:
        if row["payload"] != data:
            raise Problem("conflict")
        return row["result"]
    result = action()
    c.execute(
        "insert into operation_keys values(%s,%s,%s,%s)",
        (scope, key, J(data), J(result)),
    )
    return result


def event(c, task, message, run=None):
    c.execute(
        "insert into events(task_id,message,run_id) values(%s,%s,%s)",
        (task, message, run),
    )
    return c.execute(
        "update tasks set version=version+1 where id=%s returning version", (task,)
    ).fetchone()


def transition(c, task, state, msg, run=None):
    c.execute("update tasks set status=%s,progress=null where id=%s", (state, task))
    c.execute("update jobs set status=%s where task_id=%s", (state, task))
    if state != "running":
        c.execute(
            "update runs set active=false where active and job_id in(select id from jobs where task_id=%s)",
            (task,),
        )
    return event(c, task, msg, run)


def claim(c, profile, worker, task_id=None):
    old = c.execute(
        """select r.id,j.task_id,r.expires_at<=clock_timestamp() expired from runs r join jobs j on j.id=r.job_id where r.active and r.profile=%s""",
        (profile,),
    ).fetchone()
    if old:
        if not old["expired"]:
            return
        transition(c, old["task_id"], "ready", "Аренда истекла", old["id"])
    job = c.execute(
        """select * from jobs where profile=%s and (%s::int is null or task_id=%s) and status='ready' and available_at<=now()
 order by priority desc,available_at,id for update skip locked limit 1""",
        (profile, task_id, task_id),
    ).fetchone()
    if not job:
        return
    import secrets

    lease, token = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    run = c.execute(
        """insert into runs(job_id,worker_id,profile,attempt,token,lease,expires_at)
 values(%s,%s,%s,(select count(*)+1 from runs where job_id=%s),%s,%s,clock_timestamp()+interval '90 seconds') returning id,expires_at,attempt""",
        (job["id"], worker, profile, job["id"], digest(token), digest(lease)),
    ).fetchone()
    tid = job["task_id"]
    transition(
        c,
        tid,
        "running",
        f"{profile} · {job['stage']} · попытка {run['attempt']}",
        run["id"],
    )
    spec = c.execute(
        "select spec,sha,answers from tasks where id=%s", (tid,)
    ).fetchone()
    return {
        "job_id": job["id"],
        "run_id": run["id"],
        "lease_token": lease,
        "mcp_token": token,
        "expires_at": run["expires_at"],
        "input_manifest": dict(task_id=tid, stage=job["stage"], **spec),
    }


if __name__ == "__main__":
    migrate()
