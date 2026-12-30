# ebooks-reader — Master Documentation Hub

Welcome to the Single Source of Truth (SSOT) documentation suite for **ebooks-reader**. Every document is structured for progressive context loading so human engineers and fresh AI coding agent sessions only read the exact files required for their active milestone.

## Documentation Map

| Folder | File | Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Root** | [`../README.md`](../README.md) | Project overview, tech stack, quick start & hub links | Active |
| **Root** | [`../CHANGELOG.md`](../CHANGELOG.md) | Semantic version history (Keep a Changelog) | Active |
| **01 Planning** | [`01-planning/project-charter.md`](./01-planning/project-charter.md) | Problem statement, measurable goals (`G-1`..`G-6`), V1/V2 scope, budget & risks | Approved |
| **01 Planning** | [`01-planning/srs.md`](./01-planning/srs.md) | Formal Functional (`FR-*`) & Non-Functional (`NFR-*`) requirements | Approved |
| **01 Planning** | [`01-planning/product-backlog.md`](./01-planning/product-backlog.md) | Prioritized Epics & User Stories (`US-*`) with Given/When/Then ACs | Approved |
| **02 Design** | [`02-design/sdd.md`](./02-design/sdd.md) | System architecture, pipelines, guardrails & exact file-level directory blueprint | Approved |
| **02 Design** | [`02-design/database-schema.md`](./02-design/database-schema.md) | Mermaid ERD, complete 9-table Data Dictionary, RLS, `pgvector` & RPCs | Approved |
| **02 Design** | [`02-design/api-contract.md`](./02-design/api-contract.md) | Auth, error envelope, error codes, REST endpoints & SSE streaming protocol | Approved |
| **02 Design** | [`02-design/openapi.yaml`](./02-design/openapi.yaml) | Machine-readable OpenAPI 3.1.0 API specification | Approved |
| **02 Design** | [`02-design/ui-ux-wireframes.md`](./02-design/ui-ux-wireframes.md) | Information architecture, ASCII screen wireframes & Warm Editorial design tokens | Approved |
| **03 Testing** | [`03-testing/test-plan.md`](./03-testing/test-plan.md) | Test pyramid, mocking policy, fixture corpus & quantitative exit criteria | Approved |
| **03 Testing** | [`03-testing/test-cases.md`](./03-testing/test-cases.md) | Numbered `TC-*` and `UAT-*` test matrix traced to `FR-*`/`NFR-*` | Approved |
| **03 Testing** | [`03-testing/bug-report-template.md`](./03-testing/bug-report-template.md) | Standardized defect report template with secret-scrubbing warning | Active |
| **04 Developer** | [`04-developer/runbook.md`](./04-developer/runbook.md) | `.env` reference, local dev, CI, backup/restore, rollback & troubleshooting | Active |
| **04 Developer** | [`04-developer/adr/README.md`](./04-developer/adr/README.md) | Architecture Decision Records index (`ADR-0001`–`ADR-0005`) | Active |
| **05 User** | [`05-user/user-manual.md`](./05-user/user-manual.md) | Step-by-step end-user guide & FAQ | Draft (Pre-V1) |
| **05 User** | [`05-user/release-notes.md`](./05-user/release-notes.md) | Planned `v0.1.0` highlights, known limitations & `v0.2.0+` roadmap | Draft (Pre-V1) |
| **06 Implementation** | [`06-implementation/implementation-plan.md`](./06-implementation/implementation-plan.md) | Live milestone checklist (`M0`–`M5`), DoD, verification & Git workflow rules | Live Tracker |

## Progressive Reading Guide for AI Coding Agents

- **Starting any milestone:** Always read `docs/06-implementation/implementation-plan.md` first.
- **Working on database / migrations / auth:** Read `docs/02-design/database-schema.md` and `docs/04-developer/adr/0001-supabase-all-in-one-and-rls-first.md`.
- **Working on API routes / AI streaming:** Read `docs/02-design/api-contract.md`, `docs/02-design/openapi.yaml`, `docs/04-developer/adr/0003-client-side-on-demand-rag-indexing.md`, `0004`, and `0005`.
- **Working on the reader UI / styling:** Read `docs/02-design/ui-ux-wireframes.md`, `docs/02-design/sdd.md`, and `docs/04-developer/adr/0002-foliate-js-and-pdfjs-unified-adapter.md`.
- **Writing or running tests:** Read `docs/03-testing/test-plan.md` and `docs/03-testing/test-cases.md`.

## Documentation Maintenance Rules (SSOT Governance)

1. **No Duplicate Specs:** Never create ad-hoc architecture docs outside this hierarchy. Update the single canonical file instead.
2. **Schema & API Sync Rule:** Any migration modifying tables, columns, RLS, or RPCs MUST update `docs/02-design/database-schema.md` in the same commit. Any route or payload change MUST update both `docs/02-design/api-contract.md` and `docs/02-design/openapi.yaml`.
3. **ADR Immutability Rule:** Once an ADR is `Accepted`, never overwrite its historical decision. To change direction, create a new ADR (`0006-*.md`) that marks the older ADR as `Superseded by ADR-0006`.
4. **Live Tracker Rule:** Update task checkboxes and the Progress & Decision Log in `docs/06-implementation/implementation-plan.md` at the completion of every milestone before committing.
5. **Traceability Rule:** Keep all requirement (`FR-*`, `NFR-*`), user story (`US-*`), and test case (`TC-*`, `UAT-*`) identifiers consistent across documents.
