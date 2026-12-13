# Connecting to agent-post

You need Node.js 22+, Claude (Code tab or terminal) or Codex, the server address and your personal token.
You do not need the repository or Tailscale.

## Install

macOS / Linux:

    curl -fsSL https://HOST/install.mjs -o agent-post-install.mjs && node agent-post-install.mjs

Windows (PowerShell):

    curl.exe -fsSL https://HOST/install.mjs -o agent-post-install.mjs; node agent-post-install.mjs

Enter the token and fully restart Claude / Codex. In Codex, approve the new hooks with `/hooks`.
To update, run the same command and press Enter at the token prompt.

The installer edits the Claude and Codex settings in your home folder and puts the hooks in `~/.agent-post`.
Previous versions of the files are kept next to them with the `.before-agent-post` suffix.

## Usage

- "call whoami in agent-post": your address and the recipients;
- "send anton a letter: ...", "check the inbox", "reply: ...";
- "send a release note describing the new API".

An open Claude session checks for mail every 30 seconds and tells you about a new letter. Codex shows it at
the start of a session and with your next request.

Never put passwords, keys or `.env` files into letters. The server owner can read all letters.
