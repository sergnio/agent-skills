# agent-skills

My agent skills, installable as one Claude Code plugin or one skill at a time.

## Skills

### Engineering

- **[upload-image-to-github](docs/engineering/upload-image-to-github.md)**: Attach screenshots, GIFs, and screen recordings to GitHub PRs and issues, automatically shrinking anything over the 10 MB upload limit.
- **[record-video](docs/engineering/record-video.md)**: Record real browser video of a UI interaction, with side-by-side before/after comparisons and a slow-motion replay.
- **[record-voiceover](docs/engineering/record-voiceover.md)**: Record what real macOS VoiceOver announces during a browser interaction, with its caption panel, a text transcript, and optional audio.
- **[open-in-jetbrains](docs/engineering/open-in-jetbrains.md)**: Open a repo, branch, ticket, or exact file and line in Rider, WebStorm, or another JetBrains IDE, using a fresh git worktree instead of switching your checkout.
- **[browser-proof](docs/engineering/browser-proof.md)**: Prove what a web page sent, received, or logged with raw, timestamped console and network receipts.

### Research

- **[best-deal](docs/research/best-deal.md)**: Find the lowest verified price for one or more items after discounts and shipping.
- **[hard-evidence](docs/research/hard-evidence.md)**: Answer "prove it" with a verdict and receipts: live-checked links to the highest-authority source, each with a verbatim quote.

### Home

- **[appliance-repair](docs/home/appliance-repair.md)**: Diagnose a broken home appliance, find its model tag and manuals, and match the exact replacement part.

## Install

Claude Code, the whole set as one plugin:

```text
/plugin marketplace add sergnio/agent-skills
/plugin install sergnio-skills@sergnio
```

Codex, Cursor, Gemini CLI, OpenCode, and other agents, or Claude Code if you want editable copies:

```bash
npx skills add sergnio/agent-skills --skill <skill>
```

Pick one: installing both leaves you with every skill twice.

## Adding a skill

1. Create `skills/<category>/<name>/SKILL.md`, and `docs/<category>/<name>.md` for human-facing docs.
2. Add it to the `skills` array in `.claude-plugin/plugin.json`, the category's `README.md`, and the list above.
3. Bump `version` in `.claude-plugin/plugin.json` on every user-visible change, or installed copies will not update.
4. Run `claude plugin validate .` before pushing.

## License

MIT
