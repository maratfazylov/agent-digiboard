<h1 align="center">Agent Digiboard</h1>
<p align="center"><strong>Канбан для разработчиков, которые поручают задачи ИИ-агентам</strong></p>
<p align="center">
  <a href="https://github.com/maratfazylov/agent-digiboard/blob/feature/mcp-board/docs/media/demo.mp4">Смотреть демо · 12 секунд</a> &nbsp; · &nbsp;
  <a href="#start">Быстрый старт</a> &nbsp; · &nbsp;
  <a href="https://github.com/maratfazylov/agent-digiboard/blob/feature/mcp-board/docs/setup.md">Подключить MCP</a>
</p>

Открываешь доску утром и видишь, кто над чем работает, где нужен твой ответ и что уже можно проверить. В карточке задачи собраны исходная цель, критерии приёмки, история запусков и результат. Для внешних задач там же видны источник и ветка Git.

[![Доска с четырьмя колонками. Luna выполняет тесты, Astra ждёт решения, задача Cursor стоит в очереди.](docs/media/board.png)](https://github.com/maratfazylov/agent-digiboard/blob/feature/mcp-board/docs/media/board.png)

## От идеи до проверяемой задачи

Допустим, ты заметил, что после повторной доставки события иногда появляются две заявки.

1. **Опиши проблему.** Нажми **+ Задача → Tackle the task**. В режиме интервью Astra задаёт по одному вопросу. Например, что считать повтором — одинаковый ID события или совпадение всех полей?
2. **Зафиксируй критерий.** «Отправить событие с одним ID дважды на тестовый API. Убедиться, что создана ровно одна заявка». Отредактируй черновик, выбери Astra для исследования или Luna для реализации.
3. **Ответь на вопрос из карточки.** Если исполнителю не хватает данных, задача переходит в «Проверку». После ответа следующая попытка получает историю уточнений.
4. **Проверь результат.** Открой вкладки «Запуски» и «Результат». На серверном стенде итог сохраняется как черновик и ждёт проверки.

[Посмотреть интервью с Astra](https://github.com/maratfazylov/agent-digiboard/blob/feature/mcp-board/docs/media/grill.png) · [Открыть пример карточки внешнего агента](https://github.com/maratfazylov/agent-digiboard/blob/feature/mcp-board/docs/media/mcp.png)

<a id="start"></a>
## Быстрый старт

Для демо нужен **Node.js 22.12+**. База данных и API-ключи не нужны. Актуальная версия с интервью и сервером находится в ветке [`feature/mcp-board`](https://github.com/maratfazylov/agent-digiboard/tree/feature/mcp-board).

```bash
git clone --branch feature/mcp-board https://github.com/maratfazylov/agent-digiboard.git
cd agent-digiboard
npm ci
npm run dev
```

Открой адрес из терминала, обычно [localhost:5173](http://localhost:5173). Попробуй ответить Astra в **KS-41** или открыть терминал Luna в **KS-45**.

| Режим | Что можно проверить |
| --- | --- |
| Демо в браузере | Доска, интервью по шаблону и примеры отчётов. Задачи хранятся в браузере, запуски имитируются. |
| [Локальный сервер](https://github.com/maratfazylov/agent-digiboard/blob/feature/mcp-board/docs/setup.md) | Очередь PostgreSQL, обмен с тестовым исполнителем через MCP и обновления без перезагрузки. Для интервью с моделью можно подключить OpenAI. |

## Если задача появилась вне доски

Подключённый клиент регистрирует поручение через MCP. Доска выдаёт номер, например `KS-49`, и связывает его с веткой `task/KS-49`. Перед выдачей рабочей копии система проверяет задачу, исходный коммит и право агента на работу. Перед коммитом Git-хук проверяет изменённые пути.

[Настроить внешний клиент и проверку коммитов →](https://github.com/maratfazylov/agent-digiboard/blob/feature/mcp-board/docs/board-first.md)

**Статус проекта — ранний прототип.** Проверки действуют в управляемых копиях. Автономный запуск Codex, независимое ревью и обязательная проверка перед слиянием в GitHub пока в разработке.
