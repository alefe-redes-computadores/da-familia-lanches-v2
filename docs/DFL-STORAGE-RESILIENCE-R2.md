# DFL Storage & Resilience 360 — R2 (migration)
03/12/2026. Base R1 77ff73e2be7a8efaaf6d0c91f0d197765b585ecf; isolated mirror commit f7e3ec5af25c12ba43a4ceb342359bad1462fe62.

48/48 original public URLs and 44/44 distinct immutable GitHub copies were read back with full SHA-256 (6,789,452 bytes unique). No source removed. Scope is the captured public catalog/campaign inventory, not customer or private data. The key catalog/legacy-<SHA256>.webp is a shared namespace for this migration only, including the historic campaign art.

R2 migration uses the exact manifest and checked-out source bytes; validates every reference before network, verifies raw mirror and R2 through R1 core, bounded concurrency 4, retries, fail-closed. No GitHub writes in the build; no DB changes. An interrupted migration may leave verified immutable objects, safely reusable on retry. No success marker until 44/44 verified.

Ordinary/preview builds do not migrate and emit an empty routing map. Set DFL_R2_MIGRATE_COMMIT to the reviewed exact SHA in Production, keep DFL_R2_MEDIA_ENABLED=true, and redeploy that commit. Require explicit DFL_R2_LEGACY_MIGRATION_OK in build logs; clear or disarm the one-shot variable. Only after proof, set DFL_LEGACY_MEDIA_ENABLED=true and rebuild. Generated allowlist maps exact historical references whose checked-out content still matches SHA; changed/missing files stay on original origin. Renderer tries API, then independent raw mirror, then original. No commercial reference update. Rollback: disable DFL_LEGACY_MEDIA_ENABLED and rebuild or revert to prior deployment; all URLs still exist. New R1 uploads unaffected. Never delete originals in this release.

Not included: authenticated physical Admin journey, domain/CDN changes, private backups, WAF, VPS, or other services. Keep DNS, Firestore, messaging, Finance, Futstatus and Vault unchanged.
