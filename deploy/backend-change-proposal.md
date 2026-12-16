# Separate approval required: private market backend and OIDC trust

This is a concrete integration proposal, not authorization or an executed deployment.

## Proposed isolated changes

1. Package `shadow/core.mjs`, `service.mjs`, `budget.mjs`, `acceptance.mjs` behind an isolated namespace in the existing Site build. Integrate against the latest authorized site source, not an outdated local checkout. No frontend, member, LINE or quant changes.
2. Add only `/api/market-shadow/v1/{state,pending,reserve,source,verify,compare}` and owner-only `/admin/market-shadow`. Default off; no public quote/article route and no article publishing operation.
3. Inject existing trusted `admin` check, existing BUCKET, read-only formal TW article resolver, `githubJwks` and `githubRunInfo`. Reuse the site's login entry; anonymous access must return no data. Hosted login/iPhone tests require the approved deployment and are currently unverified.
4. Store an owner-approved expiring OIDC grant under `private/market-shadow-v1/grants/tw-shadow.json`, pinning repository immutable ID, exact workflow, main ref, approved commit and audience. Load the record on every request; owner revocation takes effect without restarting. There is no runner-controlled registration action. No permanent service private key or quant credential.
5. Route **all** existing market-source reservations and shadow requests through the same atomic private ledger in `budget.mjs`, seeded once from existing day's usage. Preserve the 64-request/64-MiB cap and compatible audit accounting. Do not enable `budgetCoordinatorReady` if an old source path can bypass the coordinator. This is the only proposed connection to existing market-source infrastructure; it does not modify AI schedules.
6. Confirm source-use terms and actual free Sites/R2 capacity; install a private storage budget/retention guard and run hosted CPU/RSS tests. Keep source collection blocked if any check fails. Do not upgrade plans.
7. Only after the above approval, implement the actual owner trust registration/revocation entry, deploy the protected backend, verify real OIDC against GitHub's signing keys and reject fork/PR/other workflow tokens.

## Tests already available in this branch

Synthetic schema/arithmetic, source disagreements, before-14:00/future/stale data, supplemental independence, HTML escaping, 24-field comparison, signature/issuer/audience/repo-ID/ref/workflow/SHA/event/time checks, expired/revoked trust, reload on every request, scopes, anonymous denial, private-only paths, token/receipt idempotency, concurrent reservations, quota exhaustion, durable state resumption, lease expiry, shared-limit race and five-day provenance filtering.

## Activation remains blocked

No production backend route or OIDC grant exists yet. No actual hosted CPU/whole-account capacity measurement is available. No complete source-use clearance or official-calendar validation has been recorded. Consequently the shadow cron remains inert and real scheduled samples remain 0/5.

## Safe rollout after approval

Use the existing collector repository only. Configure origin/audience as non-secret repository variables; trust pins reside in private server configuration. Copy the dormant workflow into the approved default branch only after all gates pass. Do not change the four AI tasks or any quant workflow. Begin at the next eligible official trading day and retain actual GitHub run creation/start plus server obtained/verified/completed times. Manual dispatch is explicitly excluded. Stop immediately on insufficient free capacity or unclear data rights.

## Rollback

Revoke the market grant first, disable only the new shadow workflow, retain private audit/snapshot objects, and remove the isolated routing adapter if necessary. Do not revert official articles, quant records or unrelated site releases. The dormant code and historical evidence may remain for review.
