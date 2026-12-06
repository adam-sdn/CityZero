# Interface contracts

Owner: systems-architect, coordinated with affected domain owners. Current state: **no application API, tool, event or data contracts have been agreed**.

Agree interfaces before dependent parallel implementation. Create a focused Markdown contract for each accepted boundary; use machine-readable schemas only when the stack and schema format are agreed. The orchestrator links relevant contracts to assignments and coordinates exclusive file ownership.

A contract should define:

- Purpose, scope, owner, consumers, status and related decision/backlog references.
- Inputs and outputs: fields, types, required/optional values, units, identifiers and examples.
- State/event/action semantics, ordering or timing where relevant.
- Validation, constraints, errors, failure handling and decision-authorisation boundaries.
- Compatibility/versioning expectations and how consumers will be migrated.
- Acceptance criteria and checks that consumers and independent QA can reproduce.

Use explicit statuses such as `draft`, `agreed` and `superseded`; identify who agreed the boundary. Coordinate changes with every affected owner, update consumers and verification evidence, and record material decisions in `docs/DECISIONS.md`.

This directory establishes a collaboration convention only. It does not select the application stack, invent payloads, authorise features, or expand the MVP.
