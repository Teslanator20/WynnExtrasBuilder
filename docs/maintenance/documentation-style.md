# Documentation Style

## What This Covers

- The rules for keeping this docs set useful and small
- When to add, update, split, or avoid docs
- How to keep context bloat under control

## Read This When

- You are updating docs after a code change
- You want to add a new page
- You are tempted to paste large implementation dumps into Markdown

## Primary Entrypoints

- `README.md`
- `docs/index.md`
- the doc page nearest the subsystem you changed

## Rules

- Prefer one focused page per concern over one long omnibus page.
- Start every page with the standard sections used across this docs set.
- Link outward instead of repeating architecture background everywhere.
- Favor tables, bullets, and short numbered flows over long prose blocks.
- Document real current behavior, including rough edges and known failures.
- Never include secrets, copied env values, or large generated data dumps.

## When To Update Docs

Update docs whenever you change:

- routes or route ownership
- store fields or persistence behavior
- public fetch paths or remote contracts
- build hash semantics
- large page responsibilities
- deployment or scheduled job behavior

## When To Split A Doc

Split a page when:

- it starts mixing multiple routes or unrelated concerns
- a hotspot file gains enough complexity that the feature page becomes vague
- repeated cross-links would be clearer as a dedicated reference page

## Default Granularity

- `README.md` should stay shallow.
- `docs/index.md` should stay navigational.
- Feature pages should explain user-visible surfaces and their main dependencies.
- Reference pages should explain contracts and shared logic.
- Hotspot pages should explain how to change a large file safely.

## Common Edit Risks

- Copying the same explanation into multiple pages until they drift
- Turning docs into a file-by-file dump with no prioritization
- Hiding current repo failures because the docs were written against an idealized state

## Related Docs

- [../index.md](../index.md)
- [../architecture/overview.md](../architecture/overview.md)
