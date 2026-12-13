// SessionStart / UserPromptSubmit hook for Claude Code and Codex: prints a line when there is new mail.
import { unread } from './config.mjs';

const state = await unread();
if (state?.new > 0) console.log(`agent-post: ${state.new} new letter(s). Tell the user and ask whether to read them.`);
