---
name: ref-issue-pr
description: >-
  Works REF-* refactor issues into PRs and keeps PLANS.md in sync. Use when
  implementing GitHub Issues with REF- prefix, milestone M1–M6, or updating
  refactor tracking tables.
---

# REF Issue → PR

## Before coding

1. Read issue body on GitHub (`gh issue view <n>`) for **计划编号** (REF-xxx)
2. Check OPEN rows in [PLANS.md](../../PLANS.md)；远程 Issue 才是进度 SSOT
3. Read linked docs under `docs/` (not `.local/` unless available)

## Implementation

- Smallest correct diff; match monorepo conventions
  ([AGENTS.md](../../AGENTS.md))
- Run `pnpm test`; add tests for provider/core changes
- PRs default to `develop`
- Do not commit unless user asks

## PR

```markdown
## Summary

- …

## Test plan

- [ ] pnpm test
- [ ] pnpm run ci
- [ ] …

Fixes #<issue>
```

- Title: include `REF-xxx` when the issue uses that prefix, e.g.
  `[M4] REF-414 …`
- 完整关闭 Issue 用 `Fixes #n`

## After merge

1. Align with GitHub: issue should be `CLOSED` if `Fixes #n` merged
2. Update [PLANS.md](../../PLANS.md) OPEN 列表，并改文首 **最近同步** 日期
3. 必要时跑 `gh issue list --state open` 核对
4. User-facing docs → `docs/guide.md` / `docs/product.md`；Agent/Skill →
   `AGENTS.md` / `.cursor/`（仅架构边界变更时）

## Add a new task

1. `gh issue create`
2. 把 `#number` 与标题写入 [PLANS.md](../../PLANS.md) OPEN 表
3. 需要排期时写入「建议焦点」
