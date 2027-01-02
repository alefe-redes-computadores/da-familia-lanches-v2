#!/usr/bin/env bash
# Roda dentro de `firebase emulators:exec`: semeia, sobe o app compilado e executa as jornadas.
set -euo pipefail
cd "$(dirname "$0")/.."
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GOOGLE_CLOUD_PROJECT=da-familia-lanches
# Conferência Pix ligada só no laboratório (dados fictícios, sem credencial de envio).
export DFL_BOT_PIX_CONFIRMATION_V2_ENABLED=true
# Aviso "cliente informou pagamento" ao Entregas: ligado só aqui para certificar o formato.
export DFL_SITE_PIX_INFORMED_EVENT_ENABLED=true
node tools/admin-local/seed.cjs
# Porta ocupada significaria testar uma compilação antiga: reprova em vez de medir o app errado.
if curl -s -o /dev/null http://127.0.0.1:3111/; then echo "porta 3111 ocupada por outro servidor" >&2; exit 1; fi
node node_modules/next/dist/bin/next start -p 3111 > next-journeys.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -sf -o /dev/null http://127.0.0.1:3111/ && break; sleep 1; done
node scripts/test-site-jornadas-emulador.cjs 3111
