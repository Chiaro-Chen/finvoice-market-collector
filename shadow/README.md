# 台股私有影子引擎第一階段

Development branch only. No production site deployment, OIDC trust registration, public article writes, active collector cron, or real scheduled acceptance samples.

## Components

- `core.mjs`: exact-date TWSE interface reconciliation, OHLC, breadth, turnover/trades, major stock data, supplemental institutions/margin, fixed Traditional Chinese facts and private preview. A missing FMTQIK row does not block consistent MI_INDEX core facts; a conflicting FMTQIK row does.
- `service.mjs`: RS256 GitHub OIDC issuer/audience/repository-ID/ref/workflow/commit pinning, persistent grant reload/revocation, private R2 receipts, lease/retry state, immutable snapshot objects, readback and formal article comparisons. No publish/delete/quant route exists.
- `budget.mjs`: authoritative atomic 64-request/64-MiB reservation coordinator. Disabled until **all existing source reservations** are routed through the approved coordinator. Merely reading the old usage counter is insufficient and unsafe.
- `runner.mjs`: fixed official TWSE endpoints, one request per server-issued ticket, bounded downloads, private uploads and summaries without raw prices or tokens in logs. Core sources are skipped after verification; auxiliary data are independently retried. Pending dates can resume for seven days.
- `acceptance.mjs`: five official completed trading dates, entirely scheduled provenance, source timestamps, run metadata and complete formal comparisons. Manual runs and historical replay cannot count.

## Tests

Run `node tests/shadow.test.mjs`. Tests use explicit synthetic market data and ephemeral local RSA test keys; no network fetch, production keys or account grants. Keys are generated in memory, never saved or logged. These tests are not real forward/scheduled samples.

## Fail-closed gates

`deploy/trust.example.json` is disabled. Source reservation additionally requires confirmed data-use conditions and an approved shared-budget adapter. The coordinator refuses reservations by default. OIDC acceptance alone does not authorize public writing. Grant expiry/revocation is checked on every request.

The preview handler requires an injected existing trusted owner-authorization function. Production adapters must use the site's existing server-side owner check, not arbitrary client-supplied identity. JSON/HTML use private/no-store and noindex. `/admin/market-shadow` is a proposed private route; it is not registered on the live website.

The HTTP service only constructs keys under `private/market-shadow-v1/`. It never accepts caller-defined storage paths or URLs. Grant management/initial trust registration must be performed through an owner-approved deployment procedure; no self-registration operation is exposed to the runner.

## Dormant schedule

`deploy/tw-shadow.yml.disabled` is deliberately outside `.github/workflows/` and has an inert extension. It proposes 12 weekday runs: Taipei 14:00/14:15/14:30/14:45, 15:00/15:30, 16:00, 19:00, 20:00, 21:00, 22:00, 23:00. Supplemental timing is an initial polling policy, not a guarantee of official publication time.

Enabling requires separate owner approval for the website backend and OIDC service trust, confirmed existing free capacity and legal source conditions, a verified official trading calendar, then the owner-approved isolated shadow schedule. GitHub may delay/drop cron events. Stored nominal 14:00 is a declared window; real workflow creation/start times come from GitHub's run API. They are not invented from the current clock.

No daily owner approval is part of the intended collection path. Genuine five-trading-day acceptance is currently **0/5** and cannot begin before these gates pass.

## Operational limits and remaining integration work

- Shared global cap remains 64 requests and 64 MiB reserved per day. Source attempt limit 8; retry delay grows 15/30/60/120 minutes. No retry bypasses quota.
- Official bodies are at most 1 MiB; upload envelope at most 2.2 MB. Memory/CPU limits must be measured in the actual hosted runtime before activation.
- Pending listing fails closed above 100 day objects rather than silently omitting pages. A private retention/pagination adapter is required before reaching this bound.
- Account-wide storage usage and the proposed 512-MiB private storage guard still require host integration and approval. This package is **not enabled** without capacity confirmation; there is no claim of an already installed storage cap.
- The existing production article resolver and trusted owner login must be injected through the host adapter; comparisons never modify articles.
- Real source metadata cannot prove redistribution rights. Data-use conditions must be independently confirmed before network collection is enabled.
- Published articles can omit non-core or optional values. Missing comparison fields are reported as missing, never filled or declared matched. Financial influence/weights are outside this fixed core scope.

Public repository files contain code and synthetic fixtures only. Historical snapshots, reference comparisons, source raw files and private previews are retained only in the owner's local report package.
