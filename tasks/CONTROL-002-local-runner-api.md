# Task

CONTROL-002 — MED315 Local Runner API

## Goal

Connect the Test Registry to the existing Smart Runner through a safe local HTTP controller.

## Implementation Result

- Added POST run creation and GET run-status routes to the Next.js dashboard.
- Added registry-driven request validation and Production read-only policy checks.
- Added a fixed SMART_SMOKE PowerShell adapter using an argument array and `shell: false`.
- Added an in-memory single-run store with QUEUED, RUNNING, PASSED, FAILED, and ERROR states.
- Added same-origin execution protection and sanitized structured errors.
