---
max_turns: 30
timeout_seconds: 600
allowed_tools: [Skill, WebSearch, WebFetch, Read, Write, "Bash(node:*)", "Bash(curl:*)"]
runs: 3
---

find hard evidence of this:
"ok":true from the Airship custom events API only means Airship accepted the event. If the channel is not opted in, the automation will not send a text, and nothing reports an error.
