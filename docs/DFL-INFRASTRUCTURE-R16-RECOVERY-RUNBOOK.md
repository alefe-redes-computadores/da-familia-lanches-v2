# DFL Infrastructure & Resilience 360 — R16
## Operational recovery runbook (2026-12-04)

**Scope:** DFL Site, Entregas integration, DFL-specific Evolution/Redis/PostgreSQL and Supabase synchronization tables. No changes to other VPS tenants, Finance data, or unrelated services. This is a recovery procedure and evidence register, not a claim of disaster recovery in production.

### Current architecture
- Cloudflare DNS, R2 public media mirror, CDN read preference with canonical-source fallback; GitHub and Vercel remain in service.
- Private R2 backup prefix protected by 30-day retention lock. No automatic deletion, no public backup URL.
- Authenticated encryption AES-256-GCM. The owner retains independent backup and vault master keys outside the VPS, together with an independent path to R2 access. Never commit or print keys.
- Backup services on VPS under /opt/dfl-private-backup-r4, managed by systemd. Credentials and vault have root-only permissions. Do not restore into production to test a backup.

### Schedule (America/Sao_Paulo)
| Service | Time | Successful journal marker |
|---|---|---|
| dfl-firestore-backup | daily 06:30 | DFL_FIRESTORE_DAILY_OK |
| dfl-private-backup | daily 08:00 | DFL_DAILY_BACKUP_OK |
| dfl-credentials-backup | daily 09:00 | DFL_VAULT_DAILY_BACKUP_OK |
| dfl-redis-backup | daily 11:00 | DFL_REDIS_BACKUP_OK |
| dfl-supabase-sync-backup | daily 12:30 | DFL_SUPABASE_SYNC_DAILY_OK |
| dfl-private-recovery | Sunday 10:00 | DFL_WEEKLY_RECOVERY_OK |
| dfl-retention-audit | Sunday 12:00 | DFL_RETENTION_AUDIT_OK |
| dfl-backup-health | hourly | DFL_HEALTH_OK |

The external heartbeat uses Healthchecks.io. Successful and failed pings were demonstrated in R10; alert delivery is not a substitute for backup or restore verification.

### Evidence register
- R4: encrypted PostgreSQL dump restored in an isolated lab; 37 Evolution tables; configuration and credential snapshots.
- R9: Redis RDB restored in an isolated lab; 35 keys verified. The snapshot is not a point-in-time copy of the active AOF.
- R12: consistent Firestore read-time snapshot, 3,788 documents, 30 missing-parent paths, 100 collections, 7,637 estimated reads.
- R13: three scoped Supabase sync tables (631 + 12 + 51 rows), six RPC definitions restored in isolated PostgreSQL, row counts and security metadata verified.
- R14: actual authenticated daily service run, same 694 rows, exact snapshot equality, restoration of the new dump in a second isolated database, authenticated encrypted upload and download; timer enabled; endpoint denies missing and invalid credentials. DFL-only scope; other Supabase tables are not included.
- R15: 169 Authentication accounts exported, three password-provider hashes present, hash config present, two deployed composite indexes, no field overrides or TTL, one released Firestore ruleset exactly matching the versioned Git blob. Vault entry encrypted, decrypted/compared and backed up externally; 13 vault archive entries.
- R15.5: actual Firestore emulator 1.22.0 restore in network-none Docker container. All 3,788 documents and 30 missing parents matched by typed canonical fields. No production database writes; laboratory removed. Creation/update timestamps assigned by restore are not preserved as system metadata, and emulator tests do not prove production security-rule enforcement.
- Last supplied health report: 20/20 checks OK at 2026-12-04T03:49:25Z.

### Restore order after an actual outage
1. Isolate incident, prevent accidental duplicate processing and preserve existing snapshots. Do not wipe an existing host.
2. Obtain owner-held master keys and independent scoped R2 access through a secure local terminal; bootstrap from a trusted pinned source. Recover manifests before data and authenticate each encrypted object. Keep all decrypted staging in private RAM or encrypted storage.
3. Verify archive hashes, inventory and dependencies. Select a known complete snapshot for each component; timestamps differ between components, so the system is not an atomic cross-database snapshot.
4. Restore vault ciphertext and validate entries with the separate master key. Recover only needed credentials; rotate compromised keys. Install root-only configuration on a clean isolated host. Do not use the vault's ciphertext as plaintext configuration.
5. Restore PostgreSQL and Redis into isolated instances with workers stopped. Restore the scoped Supabase dump and six functions only after comparison of schema, ACL, RLS and row hashes. Do not replace other Supabase tables. Baseline R13 archive is an R14 dependency; retain it.
6. Use authenticated Firestore NDJSON snapshot, validate document paths and exact typed values, restore on a disposable environment first. Preserve missing parent paths without creating placeholder documents. Reconcile references, users and order ownership before any production recovery.
7. Restore Authentication from sealed R15 export only under explicit owner authorization, following official Firebase import requirements and protecting password hash parameters. Preserve UIDs. Providers and their secrets may require independent reconfiguration. Do not assume account export restores active sessions, OAuth configuration, or production sign-in behavior.
8. Compare current rules and indexes with the recovered configuration; do not blindly deploy. Third GitHub index (Pedidos: userId ASC, data DESC) was not found live. Storage was not certified; Spark limitations remain.
9. Validate Site/Entregas integration, DNS, CDN fallback, tracking, WhatsApp, order and payment transitions, email delivery and worker idempotence using authorized test records. Enable production workers only after reconciliation and approval.
10. Re-enable timers/health, verify actual successful runs and external heartbeat; record evidence and retain all existing archives.

### Safe operational commands
- `systemctl list-timers --all` — filter to the DFL units above.
- `/opt/dfl-private-backup-r4/health.sh report` — read-only report.
- `systemctl start dfl-retention-audit.service` — read-only R2 inventory; no automatic deletion.
- `journalctl -u dfl-supabase-sync-backup.service --grep='^DFL_SUPABASE_SYNC_DAILY_OK ' -n 1 --no-pager -o cat` — example success marker; use exact corresponding unit and marker for others.
- Do not invoke worker replay, delete archives, import production data, or restart unrelated services as part of routine certification.

### Pinned source references
- R4 backup automation: 5ac63dcd18eeb2ce1ab40f2a44838f086d66fb4c
- R4 weekly recovery: 12f2b726affab3ecc58d38b796ed83c32b97e56f
- R4 vault daily: 6df46fbed3efdbefa388557a22b6f7b989dd0e84
- R9 Redis: f3f266d05da8e68876c1cb1b4269e7c7cd8390af
- R12 Firestore automation: d185a73cf49ccc88a1b1da53ffd46f642e785a48
- R13 isolated restore FIX2: cac0bc068782343f84025c9eba7a7e890f731858
- R14 installer: 1e4a304bf434f130564a695fa859aefe61b05190
- R15 complementary export source: 0e5729c2db4c7b6fc3ca2a66518ad6d4165d5d77 (runtime FIX1 accepted numeric project ID only after matching Cloud Resource Manager; successful evidence supplied by operator)
- R15 Firestore emulator restore: 571224c30862ba7cd7a20ab3ac64af0ae0003831

### Residual gates (no false green)
- Revoke temporary Firebase complementary role, retain Cloud Datastore Viewer, verify with IAM probe. Last observed role remained active. Regrant only for explicitly authorized refresh, then revoke. R15 Authentication/config is a manual point-in-time export, not a daily one.
- Confirm first actual timer-triggered successful Firestore and Supabase runs; manual service success and active timer alone do not establish scheduled-run success.
- Authentication import/sign-in recovery has not been functionally certified. Storage inventory/recovery not certified. Full bare-host disaster exercise and cross-system reconciliation not certified.
- Confirm owner has both independent master keys and an independent R2 access path, without transmitting secrets.
- Confirm domain, mail and tracking journeys if not already independently evidenced.
- No automatic deletion. Review retention and storage growth periodically. Do not claim a permanent free-cost guarantee.
- No production promotion or merge is implied by this runbook. This file contains no credential values or customer records.
