---
name: open-in-jetbrains
description: Open a repo, branch, ticket (e.g. "PROJ-123"), worktree, or specific files and lines in a JetBrains IDE (Rider, WebStorm, IntelliJ IDEA, PyCharm, GoLand, and others) on macOS. Use when the user says "open this in Rider", "open the branch in WebStorm", "open the PR in my editor", or asks to show where code, settings, or variables live in their IDE.
---

# Open in JetBrains

All logic lives in `scripts/open-in-jetbrains.sh` (relative to this skill). Decide what to open, run it once, relay its output.

```bash
scripts/open-in-jetbrains.sh <ide> [--repo <dir>] [--branch <branch-or-ticket>] [target ...]
```

- `<ide>`: the launcher name, e.g. `rider` for .NET repos and `webstorm` for web repos, or the IDE the user names.
- `--repo`: pass it when the repo isn't the current directory.
- `--branch`: pass it when the user names a branch, ticket, PR branch, or worktree folder; the script reuses a matching worktree or creates one under `.worktrees/`, never switching the main checkout, and copies missing `.env*` and `local.settings.json` files in.
- The script opens the checkout project first, then opens each `path` or `path:line` in its editor. Use paths relative to the checkout root or absolute paths in that checkout.
- Rider prefers a root `.sln` and picks the one with the most projects when several qualify. It checks nested solutions when there is no root solution and opens the checkout folder when none is available. Pass a `.sln` to select it explicitly.
- Other IDEs open the checkout folder as the project. Pass a directory by itself to open that directory as a project.
- For "show me where X is", grep for the line numbers first, then pass every location in one call.
- For a GitHub PR, get its branch with `gh pr view <n> --json headRefName -q .headRefName` and `git fetch` it first.

## Exit codes

- **0**: relay the project and any requested file locations from the "Opened ..." lines.
- **1** (not found) or **3** (usage or worktree error): relay the error; never create a worktree by hand or force a checkout.
- **2** (ambiguous): show the candidates, ask which one, re-run with the exact name.
