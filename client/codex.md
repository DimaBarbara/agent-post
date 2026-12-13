# Підключення Codex

Задай змінні середовища `AGENT_POST_TOKEN` і `AGENT_POST_URL`, тоді додай у `~/.codex/config.toml`:

```toml
[mcp_servers.agent-post]
url = "URL/mcp"
bearer_token_env_var = "AGENT_POST_TOKEN"

[mcp_servers.agent-post.tools.send_message]
approval_mode = "prompt"

[mcp_servers.agent-post.tools.reply]
approval_mode = "prompt"

[mcp_servers.agent-post.tools.withdraw_message]
approval_mode = "prompt"

[[hooks.SessionStart]]
[[hooks.SessionStart.hooks]]
type = "command"
command = "node /ABSOLUTE/PATH/check-inbox.mjs"

[[hooks.UserPromptSubmit]]
[[hooks.UserPromptSubmit.hooks]]
type = "command"
command = "node /ABSOLUTE/PATH/check-inbox.mjs"
```

Новий хук треба підтвердити в `/hooks`. Потім напиши: «виклич whoami в agent-post».
