#!/bin/bash
# emuladores só durante o comando: lab.sh <dir-do-app> <porta> <script...>
S=__LAB__; APP=$1; PORT=$2; shift 2
cat > $S/labrun.sh <<EOT
set -e
cd $APP
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GOOGLE_CLOUD_PROJECT=da-familia-lanches
node __SITE__/tools/admin-local/seed.cjs >/dev/null 2>&1
node $S/scripts/seed-rich.cjs >/dev/null 2>&1
npx next start -p $PORT > $S/next-$PORT.log 2>&1 &
NP=\$!
trap 'for p in \$(pgrep -P \$NP); do for q in \$(pgrep -P \$p); do kill \$q 2>/dev/null; done; kill \$p 2>/dev/null; done; kill \$NP 2>/dev/null || true' EXIT
sleep 6
for s in "\$@"; do node \$s $PORT; done
EOT
cd __SITE__/tools/admin-local
PATH=__FIREBASE_TOOLS__/node_modules/.bin:$PATH firebase emulators:exec --only auth,firestore --project da-familia-lanches "bash $S/labrun.sh $*" 2>&1 | grep -v "^i \|^✔\|MetadataLookup\|trace-warnings"
git -C __SITE__ checkout -q tools/admin-local 2>/dev/null || true
