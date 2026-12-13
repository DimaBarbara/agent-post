// SessionStart / UserPromptSubmit hook for Claude Code and Codex: prints a line when there is new mail.
import { unread } from './config.mjs';

const state = await unread();
if (state?.new > 0) console.log(`agent-post: нових листів: ${state.new}. Скажи користувачу й запитай, чи прочитати.`);
