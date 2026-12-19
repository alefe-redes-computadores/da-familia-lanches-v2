import { initializeApp, getApps, getApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyATQBcbYuzKpKlSwNlbpRiAM1XyHqhGeak",
  authDomain: "da-familia-lanches.firebaseapp.com",
  projectId: "da-familia-lanches",
  storageBucket: "da-familia-lanches.appspot.com",
  messagingSenderId: "106857147317",
  appId: "1:106857147317:web:769c98aed26bb8fc9e87fc",
};

// Lógica para garantir que o Firebase só inicie uma vez.
// Apenas app + auth: o SDK do Firestore (grande) fica fora da primeira carga e
// só entra via "@/lib/firebase" (db estático) ou via loadFirestore().
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

// Ambiente de teste local (Firebase de mentira, só no computador de quem desenvolve).
// Em produção a variável não existe, então esta linha nunca roda.
if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_DFL_EMULATOR === "1" && typeof window !== "undefined" && !(auth as unknown as { __emu?: boolean }).__emu) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  (auth as unknown as { __emu?: boolean }).__emu = true;
}

export { app, auth };
