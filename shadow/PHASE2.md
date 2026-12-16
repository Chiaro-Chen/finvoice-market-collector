# Phase 2 private integration

Website v469 deployed from production v465, isolated market backend only. No scheduled market collection is active. Source-use authorization, account-wide free capacity, exact-year official calendar and real iPhone login remain blocking activation gates. Manual OIDC probe and persistent revocation passed; probe-only trust is revoked and manual probe workflow disabled. No formal articles, public layout, AI schedules or quant systems changed.

Runner delegates to the existing shared source coordinator, avoiding duplicate downloads and sharing the original 64-request / 64-MiB cap. The dormant workflow uses ephemeral read-only Actions access for run metadata, never stores the token, and is not installed as an active scheduled workflow.

GitHub immutable subjects include owner/repository IDs; pin the exact subject returned by repository OIDC configuration. Never relax issuer, audience, repo ID, workflow, SHA or expiry checks. Five real scheduled trading-day samples remain 0/5.
