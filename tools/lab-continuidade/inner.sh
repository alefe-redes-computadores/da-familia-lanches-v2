set -e
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GOOGLE_CLOUD_PROJECT=da-familia-lanches GCLOUD_PROJECT=da-familia-lanches
cd __SITE__
node tools/admin-local/seed.cjs >/dev/null 2>&1
DFL_INTEGRATION_SIGNING_SECRET=lab-only-secret-lab-only-secret-0001 DFL_ENTREGAS_INTEGRATION_URL=http://127.0.0.1:3177 DFL_INTEGRATION_RELAY_ENABLED=true npx next start -p 3231 > __LAB__/site.log 2>&1 &
SP=$!
cd __ENTREGAS__
FIRESTORE_EMULATOR_HOST=127.0.0.1:8094 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9098 GCLOUD_PROJECT=demo-dfl-entregas-lab GOOGLE_CLOUD_PROJECT=demo-dfl-entregas-lab DFL_INTEGRATION_SIGNING_SECRET=lab-only-secret-lab-only-secret-0001 DFL_SITE_INTEGRATION_URL=http://127.0.0.1:3231/api/integration/events DFL_REDELIVERY_REQUEST_ENABLED=1 DFL_DELIVERY_FAILED_EMIT=1 DFL_REVERSE_INTEGRATION_RELAY_ENABLED=true DFL_REVERSE_WORKER_SECRET=lab-reverse-secret npx next dev --hostname 127.0.0.1 --port 3177 > __LAB__/ent.log 2>&1 &
EP=$!
killtree(){ for k in $(pgrep -P $1); do killtree $k; done; kill $1 2>/dev/null || true; }
trap 'killtree $SP; killtree $EP' EXIT
sleep 10
node __LAB__/rehearsal.cjs
