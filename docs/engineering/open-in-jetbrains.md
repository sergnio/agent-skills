# open-in-jetbrains

An agent skill that opens a repo, branch, ticket, or exact `file:line` locations in a JetBrains
IDE. The agent only decides what to open; one script does the rest, so the same request always
opens the same thing.

```text
$ scripts/open-in-jetbrains.sh rider --branch PROJ-123
Created worktree /Users/me/projects/api/.worktrees/PROJ-123
On PROJ-123-add-alert-store at /Users/me/projects/api/.worktrees/PROJ-123
Copied src/Api/local.settings.json into the worktree
Opened Api.sln in Rider

$ scripts/open-in-jetbrains.sh webstorm src/config.ts:42 src/env.ts:7
Opened src/config.ts:42 in WebStorm
Opened src/env.ts:7 in WebStorm
```

## What it does

- **Project**: with no target, Rider opens the single `.sln` at the repo root; other IDEs open the folder.
- **Branches and tickets**: `--branch` matches branch names (local and `origin`) and worktree
  folder names, exact matches first, then a single partial match. More than one match lists the
  candidates and exits 2.
- **Worktrees, never checkouts**: a matching worktree is reused. A branch without one gets a new
  worktree at `.worktrees/<ticket>` (or `.worktrees/<branch>`), and `.worktrees/` is added to
  `.git/info/exclude` if nothing ignores it yet. Your main checkout is never switched.
- **Local config**: missing gitignored `.env*` and `local.settings.json` files are copied from the
  main checkout into the worktree, so it runs right away.
- **Files at a line**: `path:line` targets open at that line.

Exit codes: 0 opened, 1 not found, 2 ambiguous, 3 usage or worktree error.

## Install

Claude Code:

```text
/plugin marketplace add sergnio/agent-skills
/plugin install sergnio-skills@sergnio
```

Codex, Cursor, Gemini CLI, OpenCode, and other agents:

```bash
npx skills add sergnio/agent-skills --skill open-in-jetbrains
```

## Requirements

- macOS, with the IDE installed in Applications
- For `path:line` targets, the IDE's shell launcher on PATH (e.g. `rider`, `webstorm`), from
  JetBrains Toolbox > Settings > Tools > Shell scripts or Homebrew
- Supported IDEs: `rider`, `webstorm`, `idea`, `pycharm`, `goland`, `phpstorm`, `rubymine`,
  `clion`, `datagrip`, `rustrover`, `studio`
