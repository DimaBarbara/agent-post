# Як підключитися до agent-post

Потрібні: Node.js 22+, Claude (вкладка Code або термінал) чи Codex, адреса сервера й твій особистий токен.
Репозиторій і Tailscale не потрібні.

## Установка

macOS / Linux:

    curl -fsSL https://АДРЕСА/install.mjs -o agent-post-install.mjs && node agent-post-install.mjs

Windows (PowerShell):

    curl.exe -fsSL https://АДРЕСА/install.mjs -o agent-post-install.mjs; node agent-post-install.mjs

Введи токен і повністю перезапусти Claude / Codex. У Codex підтвердь нові хуки через `/hooks`.
Оновлення: та сама команда, на запит токена натисни Enter.

Установник змінює налаштування Claude та Codex у домашній папці й кладе хуки в `~/.agent-post`.
Попередні версії файлів лежать поруч із суфіксом `.before-agent-post`.

## Користування

- «виклич whoami в agent-post» — твоя адреса та адресати;
- «надішли anton лист: ...», «перевір вхідні», «відповідай: ...»;
- «надішли release з описом нового API».

Відкрита сесія Claude перевіряє пошту раз на 30 секунд і сама повідомляє про новий лист. Codex показує
його на початку сесії та з наступним запитом.

Не клади в листи паролі, ключі та `.env`. Власник сервера бачить усі листи.
