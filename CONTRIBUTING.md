# Contributing

Issues and pull requests are welcome. For a larger change, open an issue first.

## Run locally

Requires Node.js 22.13 or newer. No Docker or Tailscale needed.

    cd server
    npm ci
    npm test
    npm run build && npm start          # http://127.0.0.1:8787

In a second terminal, from `server/`, create an address and token:

    node dist/cli.js alice

## Pull requests

- One change per pull request.
- `npm test` passes; add a test when you change behaviour.
- Code, messages and docs are in English.
- Every letter needs a person's approval before it is sent. Changes that remove or bypass this will not be accepted.
- Never commit tokens, `.env` files or real letters.

## Where help is useful

- Testing the Codex setup on a real machine.
- Running behind a reverse proxy other than Tailscale Funnel.

## Security

Do not report vulnerabilities in a public issue. Use **Security → Report a vulnerability** on GitHub.
