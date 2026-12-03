# DFL Storage Resilience R2 — production evidence
Date: 2026-12-03
Scope: public legacy media only; no Firestore, order, DNS or messaging writes.

- Integrated main: 6297008b2229ca267321c74179f3a1a52e63dc9b; PR #6 head b219cb211feddb33ef58e9897947193c8b08be06.
- GitHub immutable public media copy: f7e3ec5af25c12ba43a4ceb342359bad1462fe62.
- CI PR sales 47151986436 success; R85 47151986353 success; merged sales 47152323368 success; Android Admin 47152322835 success.
- Copy-only Vercel dpl_4kDLDL99wbNMmFPMa3J7UFt4yT97 READY: explicit DFL_R2_LEGACY_MIGRATION_OK, 48 references and 44 exact GitHub/R2 SHA256 objects. One-shot gate disarmed (zero SHA).
- Final Vercel dpl_3cVGwepWYie7GWnQo1yfu8WmRC8r READY, public alias dafamilialanches.vercel.app confirmed. Explicit DFL_R2_LEGACY_ROUTING: 48 verified references; 0 changed references preserved on original origin. Legacy routing true; R1 remains active.
- Independent public API and raw GitHub readback 44/44 each, 6,789,452 bytes unique, exact size and SHA256. Original sources 48/48. Final API repeat 44/44. All 44 source files decoded as WebP using sharp. Production home HTTP 200; 48/48 manifest references found in live HTML/bundles; five distinct legacy keys in initial HTML.
- Chromium real mobile 390x844: 22 loaded legacy images; desktop 1366x900: 4 loaded. Injected browser request failure on primary route: GitHub fallback loaded, 20 primary requests intercepted. Injected primary and mirror route failures: original fallback loaded, 16+16 requests intercepted. No provider outage induced.
- Both production admin upload routes rejected unauthenticated requests with HTTP 401 AUTH_REQUIRED. Authenticated physical Admin upload not performed; previous R1 simulated authenticated handler tests passed.
- Error/fatal runtime log query on final deployment returned no grouped rows in last 15m (limited window, not a guarantee of zero errors).
- Rollback: production deployment dpl_4kDLDL99wbNMmFPMa3J7UFt4yT97 was verified with legacy routing OFF; original URLs unchanged. Disable DFL_LEGACY_MEDIA_ENABLED and rebuild or roll back to verified OFF deployment. Keep DFL_R2_MEDIA_ENABLED for new uploads. Never delete original images as part of R2.
- No private backups, DNS migration, WAF, VPS, CDN custom domain or media admin UI certified by this release. No credentials in evidence.
