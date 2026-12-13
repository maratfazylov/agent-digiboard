# agent-digiboard

Интерактивный прототип канбан-доски для Astra и Luna. React, TypeScript, Vite.
Задачи сохраняются в localStorage. Запуски, проверки и отчёты имитируются. Подключений к Codex и торговым площадкам нет.

## Запуск

Для Node.js 22.12+ выполните `npm ci`, затем `npm run dev`.
Команда `npm run build` проверяет типы и собирает приложение в dist.

## Проверка интерфейса

Запустите `python -m http.server 3000 --bind 127.0.0.1 --directory dist`.
Во втором терминале выполните `python smoke.py`. Нужны Python с Playwright и Chromium по пути /usr/bin/chromium.
