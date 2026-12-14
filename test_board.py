import asyncio
import os
import secrets
import socket
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from playwright.sync_api import sync_playwright


def test_board(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_RUNTIME_DIR", str(tmp_path))
    import pgserver

    from server.db import db, migrate

    pg = pgserver.get_server(tmp_path / "data", cleanup_mode="delete")
    for k in ["BOARD_PASSWORD", "ASTRA_SECRET", "LUNA_SECRET"]:
        monkeypatch.setenv(k, secrets.token_hex(24))
    monkeypatch.setenv("BASE_SHA", "a" * 40)
    monkeypatch.setenv("BOARD_DSN", pg.get_uri())
    monkeypatch.setenv("BOARD_PATHS", "tests/")
    migrate()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "server.app:app",
            "--port",
            str(port),
            "--no-access-log",
        ]
    )
    try:
        for _ in range(80):
            try:
                if httpx.get(url).status_code == 401:
                    break
            except httpx.ConnectError:
                time.sleep(0.1)

        def claim(i):
            return httpx.post(
                url + "/internal/jobs/claim",
                json={"profile": "astra", "worker_id": str(i)},
                headers={"Authorization": "Bearer " + os.environ["ASTRA_SECRET"]},
            )

        assert claim(0).status_code == 204

        def auth(token):
            return {"Authorization": "Bearer " + token}

        async def exercise(token, resumed=False):
            async with (
                httpx.AsyncClient(headers=auth(token)) as client,
                streamable_http_client(url + "/mcp", http_client=client) as (
                    read,
                    write,
                    _,
                ),
                ClientSession(read, write) as session,
            ):
                await session.initialize()
                assert {t.name for t in (await session.list_tools()).tools} == {
                    "get_task",
                    "get_result",
                    "report_progress",
                    "ask_human",
                }
                task = await session.call_tool("get_task", {"task_id": 1})
                assert task.structuredContent, task
                if resumed:
                    assert task.structuredContent["answers"][0]["reply"] == "A"
                    return
                assert (await session.call_tool("get_task", {"task_id": 2})).isError
                data = {"request_id": "p", "step": "Анализ", "completed": 1, "total": 3}
                first = await session.call_tool("report_progress", data)
                assert not first.isError, first
                assert (
                    first.structuredContent
                    == (
                        await session.call_tool("report_progress", data)
                    ).structuredContent
                )
                assert (
                    await session.call_tool("report_progress", {**data, "step": "B"})
                ).isError
                assert not (
                    await session.call_tool(
                        "ask_human",
                        {
                            "request_id": "q",
                            "question": "Какой API?",
                            "reason": "Варианты",
                            "options": ["A", "B"],
                        },
                    )
                ).isError

        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path="/usr/bin/chromium", args=["--no-sandbox"]
            )
            page = browser.new_page(
                http_credentials={
                    "username": "board",
                    "password": os.environ["BOARD_PASSWORD"],
                }
            )
            page.set_default_timeout(5000)
            page.on("pageerror", lambda e: print(e))
            page.goto(url, wait_until="domcontentloaded")
            page.get_by_text("SSE · подключено").wait_for()
            page.get_by_text("Задача", exact=True).click()
            page.fill("[name=title]", "Сценарий")
            page.fill("[name=g]", "Тест")
            page.get_by_text("Создать задачу").click()
            page.wait_for_selector(".card")
            with ThreadPoolExecutor(2) as pool:
                responses = list(pool.map(claim, [1, 2]))
            assert sorted(r.status_code for r in responses) == [200, 204]
            run = next(r.json() for r in responses if r.status_code == 200)
            token = run["mcp_token"]
            with ThreadPoolExecutor(1) as executor:
                executor.submit(asyncio.run, exercise(token)).result()
            assert httpx.post(url + "/mcp", headers=auth(token)).status_code == 401
            page.get_by_text("Рассмотреть").click()
            page.fill("[name=reply]", "A")
            page.get_by_text("Ответить и продолжить").click()
            page.wait_for_selector(".s0")
            resumed = claim(1).json()
            assert resumed["run_id"] != run["run_id"]
            with ThreadPoolExecutor(1) as executor:
                executor.submit(
                    asyncio.run, exercise(resumed["mcp_token"], True)
                ).result()
            with db() as c:
                c.execute("update runs set expires_at=now()")
            assert (
                httpx.post(url + "/mcp", headers=auth(resumed["mcp_token"])).status_code
                == 401
            )
            last = claim(2).json()
            endpoint = url + f"/internal/runs/{last['run_id']}"
            assert (
                httpx.post(
                    endpoint + "/heartbeat", headers=auth(last["lease_token"])
                ).status_code
                == 200
            )
            body = {"request_id": "final", "summary": "Проверка результата"}
            for _ in range(2):
                response = httpx.post(
                    endpoint + "/finish", headers=auth(last["lease_token"]), json=body
                )
                assert response.status_code == 200
            assert claim(1).status_code == 204
            page.get_by_text("Проверка результата").click()
            page.get_by_text("Черновик · не проверен").wait_for()
            with db() as c:
                assert c.execute("select count(*) n from results").fetchone()["n"] == 1
            from server.fake import attempt

            page.get_by_text("Доска", exact=True).click()
            page.get_by_text("Задача", exact=True).click()
            page.fill("[name=title]", "Тест Luna")
            page.fill("[name=g]", "Пример")
            page.select_option("[name=assignee]", "Luna")
            page.select_option("[name=path]", "tests/")
            page.fill("[name=criteria]", "Ответ получен")
            page.get_by_text("Создать задачу").click()
            page.wait_for_selector(".s0")
            with ThreadPoolExecutor(1) as executor:
                executor.submit(asyncio.run, attempt("luna", port)).result()
                page.locator(".card").filter(has_text="Тест Luna").click()
                page.fill("[name=reply]", "Таймаут")
                page.get_by_text("Ответить и продолжить").click()
                page.wait_for_selector(".s0")
                executor.submit(asyncio.run, attempt("luna", port)).result()
            page.get_by_text("Тест связи. Ответ получен — Таймаут").wait_for()
    finally:
        proc.terminate()
        proc.wait(timeout=10)
