# SETUP-05: Independent engineering environment QA

Date: 2026-12-06
Agent/role: independent QA delegate (`qa-engineer` responsibility)
Assigned scope: verify engineering configuration, team rules, shared memory and preservation; no product implementation.
Owned files: `docs/agent-reports/SETUP-05-qa-engineer.md` only.
Status: complete for orchestrator review.

## Outcome

Independent static verification passed. No material setup defect was found. Recommend
accepting the engineering environment milestone after the orchestrator integrates
the final status documents. Milestone acceptance remains the orchestrator's decision.

## Changes and ownership

Created this report only. No configuration, source code, original README, backlog,
team status or other agent-owned document was edited by QA. No application features,
dependencies, deployments, paid services or repository history changes were introduced.

## Interfaces and dependencies

The five specialist domains have explicit responsibilities, deliverables, ownership,
dependency communication, achievement reports, improvement proposals and coordination
requirements. Runtime product AI is distinguished from the engineering team.

The orchestrator owns the global backlog, integration and acceptance. The instructions
require interfaces before parallel implementation, exclusive file ownership and
independent QA for important changes. All six user approval categories are present.
The exact product MVP, stack, contracts and acceptance criteria remain open; they
are requirements for future product work, not missing setup implementation.

## TOML configuration validation

Independently parsed all six TOML files using Python 3.13 `tomllib`, with assertions
for exact configuration keys and required standalone-agent fields. Reproduce parsing:

```powershell
python -c "from pathlib import Path; import tomllib; files=sorted(Path('.codex').rglob('*.toml')); assert len(files)==6; [(tomllib.loads(p.read_text(encoding='utf-8')), print(p)) for p in files]"
```

Observed results:

- `.codex/config.toml`: `features.multi_agent = true`, `agents.enabled = true`,
  `agents.max_concurrent_threads_per_session = 5`; no other configuration keys.
- All five exact files and names exist: `systems-architect`, `ai-engineer`,
  `simulation-engineer`, `frontend-engineer` and `qa-engineer`.
- Each specialist has exactly `name`, `description` and `developer_instructions`,
  all nonempty strings. No model, reasoning, provider, approval or sandbox overrides
  are present. Parent defaults and controls remain inherited.
- Every instruction block includes responsibilities/deliverables, ownership,
  coordination, dependency reporting, achievements, proposals, cross-domain
  coordination, setup-only scope, permission inheritance and approval boundaries.

The suggested `codex --strict-config features list` route was independently attempted
but this CLI reports that strict-config is unsupported for `features`. This is a
command limitation, not a TOML validation failure.

Secondary evidence supplied by the orchestrator: the supported command
`codex app-server --strict-config --print-startup-config` exited 0. Its output contained
`appServerVersion` and `configRequirements`; the orchestrator captured the command output
and printed only its exit code and top-level JSON keys. That CLI check was performed
by the orchestrator, not independently repeated by this QA delegate. Nonfatal diagnostics
concerned stale temporary-directory cleanup and PATH alias creation access under
`~/.codex/tmp/arg0-windows`; no controls were bypassed.

## AGENTS.md formatting and team-rule checks

Independent Python structural checks passed for `AGENTS.md` and all seven shared
memory/README documents: one top-level heading outside fenced templates, balanced
code fences, no skipped heading level and no trailing whitespace. All 13 inline
repository path references in root `AGENTS.md` resolve. Markdown links, where present,
were checked for local targets. Manual inspection confirmed readable Markdown tables,
lists and the requested orchestrator/specialist rules.

## Shared-memory directory checks

All five required memory files exist, along with `docs/agent-reports/` and
`docs/contracts/`. Both directories contain README instructions so they are preserved
by Git. The memory documents state setup-only scope and do not invent application
schemas, choose a stack or treat candidate capabilities as an agreed MVP.

## Preservation and scope checks

`git diff --exit-code -- README.md` passed. Independent SHA-256 verification of the
original README matched the recorded baseline:

```text
8f12935d04765509c1548618038c138265e10b75b905085f420f8591de879cb3
```

The inspected working tree contains the original README and engineering configuration,
instructions and documentation only. The repository had no earlier project configuration
to merge. No unrelated existing file was overwritten.

## Limits and required fixes

No material fix is required. The configuration requests five concurrent subagents,
excluding the primary; the current chat host permits only four total slots. Repository
configuration does not change that live limit. Project loading still follows Codex
trust and configuration precedence. Static validation does not prove a new session
has loaded or executed all five custom specialists; no such claim is made here.

The setup documents were verification-pending when reviewed. The orchestrator should
integrate the QA result and record its acceptance decision. No application test suite
exists and none is expected for this infrastructure-only milestone.

## Improvement proposals

None required for setup. Keep future product decisions explicit and preserve the
report-based evidence trail when specialist implementation begins.

## Handoff

Orchestrator: review this evidence, finalise backlog/team status and decide acceptance.
Product work remains unstarted until authorised and scoped with the user.
