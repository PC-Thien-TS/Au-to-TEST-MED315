# Codex Rules for MED315 Automation

These rules apply to future Codex tasks in `F:\ai-test-system\med315-web-tests`.

## Before Starting

1. Read `docs/PROJECT_CONTEXT.md` before analyzing or changing the repository.
2. Read the active task completely and identify its explicit scope, acceptance criteria, safety constraints, and required tests.
3. Use `docs/ROADMAP.md` for context only. A roadmap entry does not authorize implementation unless the active task requests it.

## Scope and Architecture

1. Change only what the active task requires.
2. Do not redesign the architecture unless the active task explicitly requests a redesign.
3. Do not modify unrelated files, formatting, dependencies, generated files, or artifacts.
4. Preserve existing behavior outside the requested scope.
5. Do not change Production behavior outside the active task's explicit scope.
6. Treat the active repository as `F:\ai-test-system\med315-web-tests`; do not infer that historical components described in the parent README exist.

## Credentials and Secrets

1. Never hardcode usernames, passwords, tokens, cookies, connection strings, or other credentials.
2. Never commit `.env`, passwords, secrets, Playwright authentication state, or session data.
3. Use environment variables or an approved secret-management mechanism.
4. Never print secret values in terminal output, logs, reports, screenshots, or task summaries.

## Production Safety

1. Never run mutation tests on Production.
2. Do not create, update, delete, approve, submit, cancel, or otherwise change Production business data.
3. Do not weaken or bypass the existing Production opt-in guard unless the active task explicitly replaces it with stronger reviewed enforcement.
4. Treat direct Playwright execution against Production as sensitive because it can bypass the PowerShell runner guard.
5. If a requested Production action is not demonstrably read-only, stop and report the risk before executing it.

## Testing and Verification

1. After code changes, run tests relevant to the changed behavior.
2. Do not run the full 206-case smoke suite unless the active task explicitly requires it.
3. Prefer the smallest test set that proves the requested change.
4. Do not report a test as passed unless it was actually executed successfully.
5. Distinguish product failures, automation failures, environment failures, timeouts, and skipped tests in the task report.
6. Preserve failure evidence when it is needed for diagnosis.

## Repository Hygiene

1. Do not edit generated reports, screenshots, traces, dependency folders, or build output unless the task explicitly targets them.
2. Preserve pre-existing user changes and unrelated untracked files.
3. Do not commit changes unless the user explicitly requests a commit.
4. Do not add credentials or generated authentication state to Git.
5. Review `git diff` and `git status` before completing the task.

## Required Final Report

At the end of every task, report all of the following:

- **Files changed** — every file created, modified, renamed, or deleted.
- **Implementation summary** — what changed and why.
- **Tests executed** — exact relevant commands or checks that were run.
- **Test results** — pass, fail, skipped, timeout, or not run, with the reason.
- **Remaining issues** — known limitations, follow-up work, or `None`.
