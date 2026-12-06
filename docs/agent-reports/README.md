# Agent task reports

Use one Markdown report per assigned task, named `<task-id>-<role>.md`. Reports preserve reviewable evidence and handoffs. The orchestrator maintains global status, evaluates proposed improvements, assigns fixes and alone accepts milestones.

Report what was observed. Distinguish checks that passed, failed or were not run, and explain relevant limits. A claim of completion without evidence is not acceptance. QA independently verifies important changes; the implementation author's checks do not replace that review.

## Report template

```markdown
# <Task ID>: <Title>

Date: YYYY-MM-DD
Agent/role: <name>
Assigned scope: <authorised deliverable>
Owned files: <paths>
Status: <complete for review / in progress / blocked>

## Outcome
<Concrete result and how it meets the assigned criteria.>

## Changes and ownership
<Files changed and why; confirm cross-domain coordination where needed.>

## Interfaces and dependencies
<Agreed contracts, consumers, handoff needs and outstanding dependencies.>

## Verification evidence
<Exact checks/commands or inspection, results, and reproducible evidence.>
<Checks not run and reasons; remaining uncertainty or limitations.>

## Risks, blockers and required fixes
<Specific issues and proposed next owner/action, or none observed.>

## Improvement proposals
<Optional proposals and tradeoffs for orchestrator evaluation; not extra scope.>

## Handoff
<What independent QA/integration should verify; milestones remain for orchestrator acceptance.>
```

Do not include secrets, credentials, or unrelated sensitive output. Link relevant contracts and backlog items. Do not expand scope or change another owner's files without coordination; report the dependency instead.
