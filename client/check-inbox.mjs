// SessionStart / UserPromptSubmit hook for Claude Code and Codex: prints a line when there is new mail.
// Needs AGENT_POST_URL and AGENT_POST_TOKEN. Stays silent on any problem so it never blocks a prompt.
const { AGENT_POST_URL: url, AGENT_POST_TOKEN: token } = process.env;
if (url && token) {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/inbox/count`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    const count = res.ok ? (await res.json()).new : 0;
    if (count > 0) console.log(`agent-post: нових листів: ${count}. Скажи користувачу й запитай, чи прочитати.`);
  } catch {
    // The server is offline: nothing to report.
  }
}
