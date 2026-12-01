---
type: llm
weight: 1
---

- Cites the PostgreSQL project's own documentation or release notes (postgresql.org) rather than blogs or Q&A sites.
- Confirms the claim for constant (non-volatile) defaults and notes the exception: volatile defaults such as `random()` or `clock_timestamp()` still rewrite the table.
