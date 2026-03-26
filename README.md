# Git Safely Remover

A desktop GUI tool to safely remove sensitive information (API keys, passwords, certificates, private files) from git history.

![Electron](https://img.shields.io/badge/Electron-33-blue)
![React](https://img.shields.io/badge/React-18-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![License](https://img.shields.io/badge/license-MIT-green)

## Features

- **Connect any local git repo** — no authentication needed for local repositories
- **Manual removal** — browse a tree view of all files ever in git history (including deleted ones), select what to remove
- **AI-powered scan** — use your own Anthropic API key to automatically detect secrets, credentials, and sensitive data across the repo and full git history
- **Stop & resume** — pause long AI scans and pick up where you left off
- **Token usage tracking** — see real-time token counts and estimated cost per scan

## Safety

Seven layers of protection ensure nothing unexpected gets deleted:

1. **Automatic backup branch** — created before any history rewrite (`backup-before-cleanup-<timestamp>`)
2. **Pre-flight checks** — rejects if repo has uncommitted changes, mid-merge, or mid-rebase state
3. **Confirmation modal** — shows exactly which files will be removed with a 2-second delay on the confirm button
4. **Files stay on disk** — removes files from git history and adds them to `.gitignore`, but never deletes them locally
5. **Read-only AI scan** — the scan never modifies anything; you review and decide
6. **Additive `.gitignore` only** — only appends new entries, never removes existing ones
7. **Never auto-pushes** — all rewrites are local; you manually `git push --force` when ready

## Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [Python 3](https://www.python.org/) (for git-filter-repo) — `brew install python3` on macOS
- [git-filter-repo](https://github.com/newren/git-filter-repo) is bundled — no separate install needed

## Getting Started

```bash
git clone https://github.com/rutvik106/git-safely-remover.git
cd git-safely-remover
npm install
npm run dev
```

## Build

```bash
npm run build        # builds to out/
npm start            # run the built app
```

To package as a distributable (DMG / NSIS / AppImage):

```bash
npx electron-builder
```

## AI Scan

The AI scan uses the [Anthropic API](https://www.anthropic.com/) — bring your own API key. It is stored encrypted on your local machine using `electron-store` and is only ever sent to Anthropic's API. No telemetry, no cloud storage.

Supported models:
- **claude-haiku-4-5** — fast and cheap, good for large repos
- **claude-sonnet-4-6** — balanced quality and cost
- **claude-opus-4-6** — most thorough

## Tech Stack

- [Electron](https://www.electronjs.org/) + [electron-vite](https://electron-vite.org/)
- [React](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS v4](https://tailwindcss.com/)
- [Zustand](https://zustand-demo.pmnd.rs/) for state management
- [simple-git](https://github.com/steveukx/git-js) for git operations
- [git-filter-repo](https://github.com/newren/git-filter-repo) for history rewriting

## License

MIT
