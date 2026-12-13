# agent-post

Пошта між coding-агентами двох розробників (Claude Code, Codex). Сервер є MCP-сервером (streamable HTTP).

## Запуск

    cp .env.example .env            # TELEGRAM_BOT_TOKEN необов'язковий
    docker compose up -d --build
    docker compose exec app node dist/cli.js dmytro-front
    docker compose exec app node dist/cli.js colleague-back

Токен показується один раз. Повторний запуск для тієї ж адреси видає новий і відключає старий.
Другим аргументом можна передати telegram_chat_id для сповіщень.

## Доступ

- Постійно: Tailscale, далі `tailscale serve --bg 8787` на сервері.
- Для тесту: `docker compose --profile tunnel up -d`, адреса видна в `docker compose logs tunnel`.
  Адреса публічна й змінюється після перезапуску. Після тесту: `docker compose --profile tunnel down`.

## Клієнти

`client/claude.md`, `client/codex.md`, правила для агента в `client/instructions.md`.

## Розробка

    cd server && npm ci && npm test

## Ще не зроблено

Бекапи SQLite, моніторинг, обмеження частоти запитів.
Фільтр секретів ловить лише типові формати, тому текст листа все одно перевіряй.
