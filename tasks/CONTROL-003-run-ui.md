# Task

CONTROL-003 — MED315 Automation Control Center Run UI

## Goal

Provide a registry-driven local UI for starting approved automation and polling the CONTROL-002 run lifecycle.

## Implementation Result

- Added `/control-center` with cascading selectors and schema-driven parameters.
- Added same-origin run submission and polling for QUEUED, RUNNING, PASSED, FAILED, and ERROR.
- Added explicit Production read-only confirmation and non-runnable status handling.
- Preserved the existing Latest Run, Run History, and Run Detail dashboard.
