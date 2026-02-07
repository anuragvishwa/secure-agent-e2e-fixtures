# secure-agent-e2e-fixtures

Dedicated fixture repository for end-to-end testing of the Agent Security Platform UI/API.

This repo is intended to be connected in the product UI as a GitHub repository and used with `pathPrefix` values from `testbeds/e2e-fixtures/catalog.json`.

## What this repo validates

- Scan flow: `/v1/scans`
- Capability contracts: `/v1/contracts/generate-from-repo`, `/v1/contracts/diff`
- Security graph: `/v1/security-graph/extract-from-repo`, `/v1/security-graph/diff`

## Fixture matrix

See:

- `testbeds/e2e-fixtures/catalog.json`
- `testbeds/e2e-fixtures/README.md`

## Generate secret fixtures (CI-safe)

Generated fixtures are git-ignored and created at runtime:

```bash
npm run fixtures:generate-secrets
```

## Validate against hosted API

```bash
npm run fixtures:validate -- \
  --api-url https://secure.lumniverse.com \
  --api-key <API_KEY> \
  --repo-id <REPO_ID> \
  --ref main
```

Optional:

- `--only <fixture-id>`
- `--check-scan-api`
- `--out /tmp/e2e-fixture-validation.json`

## UI runbook

1. Install your GitHub App on this repo.
2. Connect this repo in your product UI (`Connected Repos`).
3. Test contracts and graph extraction using each `pathPrefix` from catalog.
4. Trigger scan and inspect findings in scan detail page.

## Notes

- `policy_removal` is a diff-only scanner category and may not appear in single-snapshot scan runs.
- Validation script only relies on public API endpoints and fixture metadata; it is independent of platform source code.
