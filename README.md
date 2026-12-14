# agent-digiboard

Канбан для Astra и Luna. В статическом демо (`npm run dev`) задачи остаются в localStorage. При запуске через FastAPI открывается отдельная доска с PostgreSQL. Данные между режимами не переносятся.

## Локальный стенд

Нужны Node.js 22.12+, Python 3.12 и отдельная пустая PostgreSQL с собственной ролью. Используйте только тестовую БД. Миграция создаёт таблицы в текущей схеме. Для отката остановите процесс и вернитесь к статическому демо. База останется на месте.

```bash
npm ci
npm run build
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export BOARD_DSN='postgresql:///agent_board'
export BASE_SHA="$(git rev-parse HEAD)"
export BOARD_PATHS='tests/'
export BOARD_PASSWORD="$(openssl rand -hex 24)"
export ASTRA_SECRET="$(openssl rand -hex 24)"
export LUNA_SECRET="$(openssl rand -hex 24)"
python -m server.db
python -m uvicorn server.app:app --host 127.0.0.1 --port 8101 &
```

Откройте http://127.0.0.1:8101 под пользователем `board` с паролем из BOARD_PASSWORD. Создайте исследование Astra. В том же терминале запустите `python -m server.fake astra`. Через три секунды откройте «Рассмотреть», отправьте ответ и повторите команду. На вкладке «Результат» появится непроверенный черновик. Для реализации Luna укажите критерии и каталог, команда — `python -m server.fake luna`. Каждый вызов берёт одну доступную задачу профиля по приоритету. Используйте пустую тестовую очередь.

BASE_SHA в примере указывает на демопроект. Сервер сохраняет переданный SHA без клонирования кода. BOARD_PATHS содержит относительные каталоги через запятую с завершающим слешем. Пустой список запрещает создание реализаций. Модель и усилие сохраняются как параметры задачи. Fake не вызывает Codex, не выполняет код и не расходует токены.

## Контракт первого этапа

- Браузер читает /api/tasks и /api/tasks/{id}, отправляет POST /api/tasks и /api/tasks/{id}/actions с X-Board: 1. Действия answer и cancel требуют version и request_id. SSE /api/events поддерживает Last-Event-ID. Клиент перечитывает актуальный снимок.
- Доверенный воркер отправляет POST /internal/jobs/claim с profile и worker_id и Bearer-секретом профиля. Ответ 204 означает пустую очередь или занятый слот. При 200 передайте агенту только mcp_token и параметры задачи. Для /internal/runs/{id}/heartbeat и /finish нужен lease_token. Аренда действует 90 секунд. Для долгой работы продлевайте каждые 20 секунд. Сверка истёкших аренд каждые 15 секунд.
- Streamable HTTP /mcp использует официальный Python SDK. Пример клиента в server/fake.py. После initialize доступны get_task, get_result, report_progress и ask_human. Описание и схемы возвращает tools/list. Вопрос завершает попытку и отзывает токен. Ответ человека приходит в answers следующей попытки. Записи используют request_id. После отзыва MCP всегда отвечает 401. Повтор принятого finish с тем же lease_token и содержимым безопасен.
- Finish принимает request_id и summary. Состояние review означает ожидание проверки. Переход в done отсутствует. Делегирование, независимый review, артефакты, полноценный runner и журнал CLI ещё не реализованы.

Стенд рассчитан на одного оператора по loopback. Не публикуйте порт в интернет. Внутренние API и MCP пока находятся на одном слушателе с интерфейсом. Не вводите секреты в задания и ответы. Для эксплуатации нужны изоляция сетей и воркеров, HTTPS, управление доступом и фильтрация данных.

## Проверки

После сборки выполните в Linux с Chromium в /usr/bin/chromium от непривилегированного пользователя:

```bash
pip install pytest pgserver==0.1.4 playwright
python -m pytest -q test_board.py
```

Тест поднимает временный PostgreSQL, ASGI-сервер и Chromium. Проверяет обе роли, MCP, SSE, конфликт request_id, конкурирующий claim, ответ человека, истечение аренды и повтор finish. Для статического демо запустите `python -m http.server 3000 --bind 127.0.0.1 --directory dist` и в другом терминале `python smoke.py`.
