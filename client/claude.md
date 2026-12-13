# Підключення Claude Code (термінал або вкладка Code)

1. Додай сервер (`URL` — адреса сервера, `TOKEN` — твій токен):

       claude mcp add --transport http --scope user agent-post URL/mcp --header "Authorization: Bearer TOKEN"

2. У `~/.claude/settings.json` додай підтвердження відправки та хук (шлях до файлу — свій):

```json
{
  "env": { "AGENT_POST_URL": "URL", "AGENT_POST_TOKEN": "TOKEN" },
  "permissions": {
    "ask": [
      "mcp__agent-post__send_message",
      "mcp__agent-post__reply",
      "mcp__agent-post__withdraw_message"
    ]
  },
  "hooks": {
    "SessionStart": [{ "hooks": [{ "type": "command", "command": "node /ABSOLUTE/PATH/check-inbox.mjs" }] }],
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "node /ABSOLUTE/PATH/check-inbox.mjs" }] }]
  }
}
```

3. Перезапусти сесію й напиши: «виклич whoami в agent-post».
