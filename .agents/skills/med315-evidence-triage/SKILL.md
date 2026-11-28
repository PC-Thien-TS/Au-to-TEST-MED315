---
name: med315-evidence-triage
description: Triage MED315 Playwright batch failures from historical CSV, JSON report, and minimal evidence; use for a batch ID, slot, or run ID investigation without exposing patient data.
---

# MED315 evidence triage

Run `node .agents/skills/med315-evidence-triage/scripts/triage.mjs --batch-id <id> --slot <SAN-001|NHI-001> [--attempt <number|latest|all>] [--run-id <id>]` from the repository root. The script reads local artifacts only and prints compact JSON. Use `--attempt all` only when comparing retries; default is `latest`. It never resumes a batch or contacts HIS.

Treat `PREPARED` as pre-submit only when the matching attempt's evidence explicitly says so. Treat `UNKNOWN`, `SUBMITTED`, missing evidence, and ambiguous receipt results as unsafe for automatic resubmission. Distinguish the historical attempt from the current CSV row, which may show a later VERIFIED result.

The parser outputs only whitelisted fields: batch ID, slot, attempt, run ID, evidence status, error classification, report location, and safe root-cause indicators. It intentionally omits names, phone numbers, patient/receipt codes, raw error messages, credentials, tokens, screenshots, DOM, and trace content. If the parser reports `UNCLASSIFIED`, inspect a narrow source segment locally, redact it, and do not paste raw artifacts into chat.

For debugging workflow use `systematic-debugging`; for completion claims use `verification-before-completion`. Browser exploration remains read-only unless the current task explicitly authorizes a mutation.
