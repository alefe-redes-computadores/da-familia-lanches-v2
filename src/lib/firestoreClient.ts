// Carrega o SDK do Firestore sob demanda, fora do JavaScript da primeira carga.
// Use nas leituras que a home/produto fazem no carregamento; o restante do site
// continua importando "db" de "@/lib/firebase".
export type FirestoreSdk = typeof import("firebase/firestore");

let pending: Promise<{ fs: FirestoreSdk; db: import("firebase/firestore").Firestore }> | null = null;

export function loadFirestore() {
  if (!pending) {
    pending = import("@/lib/firebase").then(async ({ db }) => ({ fs: await import("firebase/firestore"), db }));
    pending.catch(() => { pending = null; });
  }
  return pending;
}
