#!/usr/bin/env bash
# Roda dentro de `firebase emulators:exec`: semeia, sobe o app compilado e executa as jornadas.
set -euo pipefail
cd "$(dirname "$0")/.."
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GOOGLE_CLOUD_PROJECT=da-familia-lanches
node tools/admin-local/seed.cjs
npx next start -p 3111 > next-journeys.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -sf -o /dev/null http://127.0.0.1:3111/ && break; sleep 1; done
node scripts/test-site-jornadas-emulador.cjs 3111
