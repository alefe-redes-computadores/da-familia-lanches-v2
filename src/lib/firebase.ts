import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { app, auth } from "@/lib/firebaseAuth";

const db = getFirestore(app);

// Ambiente de teste local (Firebase de mentira). Em produção a variável não existe.
if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_DFL_EMULATOR === "1" && typeof window !== "undefined") {
  try { connectFirestoreEmulator(db, "127.0.0.1", 8080); } catch { /* já conectado */ }
}

export { app, auth, db };
