# DFL Infrastructure 360 — deployment economy and independent fallback

06/12/2026. Laboratory only. No production routing changes and no new deployments.

## Vercel quota incident
The Pix PR #22 was merged into main (8a43b39417cf612f22768e0365e1a3103849a7b0), but Vercel refused both Site and tracking HML deployments with api-deployments-free-per-day. The last known production Site remains 3b2f3b6. Do not retry repeatedly, create accounts or projects to bypass quotas, or promote an older preview with different environment settings.

Team-wide visible deployment inventory for 2026-12-05 16:38 UTC through 2026-12-06 16:38 UTC: 70 visible records (Site 14; Site HML 15; Entregas 18; Entregas HML 20; Vault 3). Visible records are NOT the provider billing counter. Provider rejection overrides the estimate.

Internal planning policy from Infrastructure R17.3: 20 planned builds, 10 contingency reserve, leave 70 of the historical 100/day limit unplanned. Review all projects and all states, including canceled previews. Never infer a guaranteed remaining quota from a list. Branches lab/* retain preview suppression; use GitHub Actions. Do not touch other projects or change billing without separate authorization. The Hobby plan is limited to personal/non-commercial use under Vercel's terms; a commercial production platform requires a compliant hosting arrangement. This document does not authorize circumvention or a paid plan.

Read-only helper: scripts/dfl-finops-quota.cjs. Synthetic tests require no credentials or network. Live GET mode requires an existing approved protected VERCEL_TOKEN and DFL_VERCEL_TEAM_ID; do not obtain or expose secrets in chat. The helper cannot deploy. An inventory/export is only an estimate; provider rejection or incomplete evidence results in HOLD. There is no automatic scheduled monitor or CI release gate configured by this commit.

## Independent contingency
contingency/cloudflare-pages/index.html is an entirely static candidate, generated from a public catalogue snapshot reconciled against the 29 product URLs in the live sitemap (all 32 public URLs passed 200/canonical/title/indexability checks). It does not call Firebase, Vercel, Supabase or other dependencies on load. It does not collect information, take payments, create orders, or claim the store is open. Only a manual WhatsApp contact and a retry link are offered. Prices are time-stamped reference values. Actual store hours were not independently verified; the page requests confirmation instead of inventing them.

Before publishing to Cloudflare Pages, use an authorized independent Cloudflare project, verify private/public boundaries, static header support, HTTPS, manual-channel behavior and current prices. Do not switch DNS or add public routes until the existing tunnel, recovery and rollback plan is reviewed. This repository does not deploy that fallback automatically. A live Cloudflare outage drill is still required.

Regenerate the page only from a fresh reviewed public catalogue snapshot: node scripts/render-dfl-contingency.cjs. The committed snapshot is a historical reference, not a live price feed.

## Other provider gates
Current DFL-Finance Supabase read-only inspection: messaging worker, ingest, audit, tracking handoff active; RLS enabled and anon/authenticated SELECT denied on dfl_messaging_outbox, dfl_messaging_semantic_fence_v1, dfl_tracking_provider_attempts_v1. This is not a full security audit or a physical WhatsApp delivery certificate. Do not alter those functions/RPCs while Pix rollout is being coordinated.

Pending external evidence: Firebase IAM revocation; Auth/Storage restore; VPS timer recurrence, independent R2 custody and new-host recovery; Cloudflare Pages/Zero Trust/CDN control plane; actual push receipt, real commercial email and reward use; actual Google indexation. No secrets, customer records, migrations or production side effects included.
