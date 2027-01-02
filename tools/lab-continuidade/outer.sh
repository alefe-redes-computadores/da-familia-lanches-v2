cd __SITE__/tools/admin-local && PATH=__FIREBASE_TOOLS__/node_modules/.bin:$PATH firebase emulators:exec --only auth,firestore --project da-familia-lanches "bash __LAB__/inner.sh"
