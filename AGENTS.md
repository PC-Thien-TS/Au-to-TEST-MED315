# MED315 agent routing

- Write or change Playwright tests: read `.agents/skills/playwright-best-practices/SKILL.md`.
- Debug a failure: read `.agents/skills/systematic-debugging/SKILL.md` and `.agents/skills/med315-evidence-triage/SKILL.md`.
- Inspect a web UI: load `agent-browser skills get core` for the installed CLI version.
- Exploratory QA: load `agent-browser skills get dogfood` after core.
- Before reporting completion: read `.agents/skills/verification-before-completion/SKILL.md` and verify the actual result.

Load only the relevant skill. Use the evidence triage script for counting and filtering; do not print full logs, DOM, or traces. Browser exploration is read-only by default. Do not create patients or confirm payments without explicit task authorization. Do not commit auth state or screenshots containing sensitive data.
