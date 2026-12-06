# M11 PIX CONFIRMATION 360 — staged, not activated

The feature flag DFL_BOT_PIX_CONFIRMATION_V2_ENABLED is OFF by absence in Site, Entregas and Edge Functions. Baselines were retrieved from production; no production mutation was performed by this commit.

1. Certify Site and Entregas receiver, operator action, actual ingest/render/worker and Postgres fence in an isolated lab.
2. Compare the current Edge Function versions and reserve RPC definition against the retained baseline. If drift exists, reconcile instead of overwriting concurrent changes.
3. Install additive RPC change and compatible Edge Functions with flag OFF; keep existing general messaging unaffected. Verify exact versions and permissions.
4. Publish compatible Entregas receiver and Site. Activate only after both deployment receipts; keep copy evidence separate from payment.
5. Activate the flag in the producers and consumers, preserve existing consent and rollout policies. No historic replay.
6. Verify audit and one new authorized confirmation. Never infer provider delivery from queue acceptance. If rollback is necessary, disable the new feature first, retain paid status and reservations, and do not replay uncertain sends.

No VPS/Evolution change is required by this design. No new WhatsApp instance, credentials, or provider bypass.
