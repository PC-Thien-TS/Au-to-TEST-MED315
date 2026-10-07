# MED315 Test Registry

The Test Registry is the typed metadata catalog for automation that can be selected by future Runner API and Automation Control Center features. It describes available tests and their runner metadata; it does not execute tests or replace the Smart Runner.

The registry is defined in `registry/med315-test-registry.ts`. Add a test by creating a `TestDefinition` with a unique ID, supported module, suite, environments, roles, status, execution metadata, and optional parameters. Runner metadata contains logical module and spec-file identifiers rather than shell commands.

Statuses have these meanings:

- `ACTIVE`: available for normal selection and execution.
- `QUARANTINED`: retained in the catalog but excluded from normal active selection while reliability or product issues are investigated.
- `DISABLED`: intentionally unavailable for execution.

Registry validation runs when the module loads and is also covered by offline unit tests. It rejects duplicate or empty IDs, unsupported enum values, and invalid parameter definitions or defaults.

Credentials, tokens, cookies, patient identifiers, and other secrets must never be stored in the registry. Future consumers will resolve approved runtime configuration through the existing environment and credential mechanisms.

The future Control Center can query this catalog to list modules, suites, environments, roles, statuses, and supported parameters. CONTROL-001 does not connect the registry to the UI or runner.
