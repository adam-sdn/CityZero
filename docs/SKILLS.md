# CITYZERO skill resources

Role assignments and task triggers are authoritative in root AGENTS.md and each
specialist TOML. Skills are repository resources, not permission grants. Read the
actual SKILL.md and required resources on relevant tasks; report reads as evidence.

The original seven design imports are tracked in skills-lock.json; cityzero-resume
is project-authored. Two mandatory review skills were additionally installed from
`vercel-labs/agent-skills` using the bundled Codex skill-installer on 2026-12-06:

| Declared skill name | Repository directory | Upstream directory |
| --- | --- | --- |
| web-design-guidelines | .agents/skills/web-design-guidelines | skills/web-design-guidelines |
| vercel-react-best-practices | .agents/skills/react-best-practices | skills/react-best-practices |

The review guideline uses its bundled references/command.md snapshot, pinned by
upstream to commit 434b7f91364665f2f733b310ec54809bf8f37937. Follow its local snapshot
instructions; do not claim a fresh network-guideline review. React rules and their
compiled AGENTS.md are retained. These two helper-installed skills are not entries
in the npm skills CLI lockfile; the local directories are the installed artifacts.
They are available to future Codex turns; current workers explicitly read them.

The UX State Machine subtree did not bundle its required repository-wide edge
checklist. The exact upstream file was copied, without modifying SKILL.md, to
`.agents/skills/ux-state-machine/runtime/capabilities/coding/checklists/edge-cases-coding.md`
from `https://raw.githubusercontent.com/Eliyce/paqad-ai/main/runtime/capabilities/coding/checklists/edge-cases-coding.md`.
The earlier approval-service usage limit was resolved. The skill now has its local
required references. Its optional Bash output validator still depends on a working
Bash runtime; report environment failures honestly rather than claiming a pass.

User identity colours, accessibility and approved product scope override conflicting
style recipes. High-End Visual Design remains explicit opt-in. No paid font,
external AI service, package installation or deployment follows from reading a skill.
