import asyncio
import json

import httpx
import pytest
from fastapi import HTTPException

from server import grill


def test_refine(monkeypatch):
    body = grill.Input(
        idea="Проверить повторы",
        title="",
        goal="",
        constraints="",
        criteria="",
        kind="Исследование",
        agent="Astra",
        turns=[],
        finish=False,
    )
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    with pytest.raises(HTTPException) as exc:
        asyncio.run(grill.refine(body))
    assert exc.value.status_code == 503
    monkeypatch.setenv("OPENAI_API_KEY", "fake")
    monkeypatch.setenv("GRILL_MODEL", "test")

    async def send(self, request, **kwargs):
        payload = json.loads(request.content)
        assert not payload["store"]
        assert payload["model"] == "test"
        assert json.loads(payload["input"])["idea"] == body.idea
        answer = {
            "ready": False,
            "question": "Что считать дублем?",
            "recommendation": "Один ID",
            "why": "Это проверяемо",
            "title": "Аудит",
            "goal": "Проверить дубли",
            "constraints": "Стенд",
            "criteria": ["Пример повторён"],
        }
        return httpx.Response(
            200,
            request=request,
            json={
                "status": "completed",
                "output": [
                    {"content": [{"type": "output_text", "text": json.dumps(answer)}]}
                ],
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    assert asyncio.run(grill.refine(body)).recommendation == "Один ID"
