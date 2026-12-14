#!/usr/bin/env python3
"""Run before editing and as a pre-commit hook in a managed worktree."""

import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path


def git(*args):
    return subprocess.check_output(["git", *args]).decode("utf-8")


def check():
    branch = git("branch", "--show-current").strip()
    match = re.fullmatch(r"task/KS-([1-9][0-9]*)", branch)
    if not match:
        raise ValueError("branch")
    base = os.environ["BOARD_BASE_SHA"]
    if not re.fullmatch("[0-9a-f]{40}", base):
        raise ValueError("sha")
    if git("merge-base", base, "HEAD").strip() != base:
        raise ValueError("base")
    paths = git(
        "diff", "--cached", "--no-renames", "--name-only", "-z", base, "--"
    ).split("\0")[:-1]
    payload = {"task_id": int(match[1]), "branch": branch, "sha": base, "paths": paths}
    verify(payload)


def verify(payload):
    port = int(os.environ.get("BOARD_PORT", "8101"))
    request = urllib.request.Request(
        f"http://127.0.0.1:{port}/external/check",
        json.dumps(payload).encode(),
        headers={
            "Authorization": "Bearer " + os.environ["KS_RUN_TOKEN"],
            "Content-Type": "application/json",
        },
    )

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None

    with urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect).open(
        request, timeout=4
    ) as response:
        if json.load(response) != {"allowed": True, "task_id": payload["task_id"]}:
            raise ValueError("denied")


def checkout(task, mirror, destination):
    base = os.environ["BOARD_BASE_SHA"]
    branch = f"task/KS-{task}"
    if not re.fullmatch("[0-9a-f]{40}", base):
        raise ValueError("base")
    payload = {"task_id": task, "branch": branch, "sha": base, "paths": []}
    verify(payload)
    mirror = Path(mirror).resolve(strict=True)
    if not mirror.is_dir():
        raise ValueError("mirror")
    destination = Path(destination).absolute()
    destination.mkdir(mode=0o700)
    subprocess.run(
        [
            "git",
            "clone",
            "--no-hardlinks",
            "--no-checkout",
            "--",
            str(mirror),
            str(destination),
        ],
        check=True,
    )

    def run(*args):
        subprocess.run(["git", "-C", str(destination), *args], check=True)

    run("remote", "remove", "origin")
    hooks = destination / ".git" / "hooks"
    hooks.mkdir(exist_ok=True)
    run("config", "core.hooksPath", str(hooks))
    hook = hooks / "pre-commit"
    shutil.copyfile(__file__, hook)
    hook.chmod(0o700)
    verify(payload)
    run("switch", "--create", branch, base)
    verify(payload)


if __name__ == "__main__":
    try:
        if len(sys.argv) == 5 and sys.argv[1] == "checkout":
            checkout(int(sys.argv[2]), sys.argv[3], sys.argv[4])
        elif len(sys.argv) == 1:
            check()
        else:
            raise ValueError("usage")
    except (ValueError, KeyError, OSError, subprocess.SubprocessError):
        sys.exit(
            "Board First: нет подтверждения задачи, ветки, аренды или допустимых путей"
        )
