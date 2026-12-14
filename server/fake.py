"""One manual attempt against a disposable local board."""

import asyncio
import os
import sys

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client


async def attempt(profile, port=8101):
    if profile not in ("astra", "luna"):
        raise ValueError("astra | luna")
    url = f"http://127.0.0.1:{port}"

    def auth(token):
        return {"Authorization": "Bearer " + token}

    async with httpx.AsyncClient(base_url=url, trust_env=False) as http:
        response = await http.post(
            "/internal/jobs/claim",
            headers=auth(os.environ[profile.upper() + "_SECRET"]),
            json={"profile": profile, "worker_id": "fake-" + profile},
        )
        response.raise_for_status()
        if response.status_code == 204:
            print("Нет доступных задач")
            return
        job = response.json()
        async with (
            httpx.AsyncClient(
                headers=auth(job["mcp_token"]), trust_env=False
            ) as client,
            streamable_http_client(url + "/mcp", http_client=client) as (
                read,
                write,
                _,
            ),
            ClientSession(read, write) as session,
        ):
            await session.initialize()

            async def tool(name, **args):
                result = await session.call_tool(name, args)
                if result.isError:
                    raise RuntimeError(name)
                return result.structuredContent

            task = await tool("get_task", task_id=job["input_manifest"]["task_id"])
            await tool(
                "report_progress",
                request_id="step",
                step="Тест связи с доской",
                completed=1,
                total=2,
            )
            await asyncio.sleep(3)
            if not task["answers"]:
                await tool(
                    "ask_human",
                    request_id="question",
                    question="Какой сценарий описать в черновике?",
                    reason="Проверка передачи ответа в новый запуск",
                    options=["Повтор события", "Таймаут"],
                )
                print("Ответьте в карточке и повторите команду")
                return
        response = await http.post(
            f"/internal/runs/{job['run_id']}/finish",
            headers=auth(job["lease_token"]),
            json={
                "request_id": "summary",
                "summary": "Тест связи. Ответ получен — "
                + task["answers"][-1]["reply"][:400],
            },
        )
        response.raise_for_status()
        print("Черновик доступен на вкладке «Результат»")


if __name__ == "__main__":
    asyncio.run(attempt(sys.argv[1]))
