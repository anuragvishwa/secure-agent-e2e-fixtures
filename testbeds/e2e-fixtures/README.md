# E2E Fixture Lab

This fixture lab is committed, CI-safe test data for end-to-end testing of:

- repo scan flow (`/v1/scans`)
- capability contracts (`/v1/contracts/generate-from-repo`, `/v1/contracts/diff`)
- security graph extraction (`/v1/security-graph/extract-from-repo`, `/v1/security-graph/diff`)

## Fixture Matrix

| Fixture ID | Path Prefix | Framework | Kind |
|---|---|---|---|
| node-safe | `testbeds/e2e-fixtures/node-safe` | nodejs | safe |
| node-vuln | `testbeds/e2e-fixtures/node-vuln` | nodejs | vuln |
| node-cross-file | `testbeds/e2e-fixtures/node-cross-file` | nodejs | cross-file |
| python-safe | `testbeds/e2e-fixtures/python-safe` | python | safe |
| python-vuln | `testbeds/e2e-fixtures/python-vuln` | python | vuln |
| frontend-safe | `testbeds/e2e-fixtures/frontend-safe` | frontend | safe |
| frontend-vuln | `testbeds/e2e-fixtures/frontend-vuln` | frontend | vuln |
| secret-generated | `testbeds/e2e-fixtures/generated/node-secrets` | nodejs | secret-generated |

See exact expectations in `testbeds/e2e-fixtures/catalog.json`.

## UI Test Runbook

1. Connect this repository in UI (`/w/<workspaceId>/repos`).
2. Go to Contracts page and run **Generate from Repo** with each `pathPrefix` above.
3. Go to Security Graph page and run **Extract from Repo** with each `pathPrefix` above.
4. For scanner checks, trigger repo scan from Repos page.

## Secret Fixtures (CI-safe)

Do not commit realistic secret-like values. Generate them locally:

```bash
npm run fixtures:generate-secrets
```

Generated output is written under `testbeds/e2e-fixtures/generated/` and ignored by git.

## Validation Harness

Run API-based validation for contracts and graph:

```bash
npm run fixtures:validate -- \
  --api-url https://secure.lumniverse.com \
  --api-key <API_KEY> \
  --repo-id <REPO_ID>
```

Optional flags:

- `--ref <branch-or-sha>`
- `--only <fixture-id>`
- `--check-scan-api` to trigger `/v1/scans` smoke check and verify aggregate categories
- `--out <path>` to control JSON result output (default `/tmp/e2e-fixture-validation.json`)

## Notes

- `policy_removal` is a diff-only scanner category; first-snapshot `/v1/scans` runs may not report it.
- Validation script is API-only and does not import platform internals.
