import { getFirestore } from "firebase/firestore";
import { app, auth } from "@/lib/firebaseAuth";

const db = getFirestore(app);

export { app, auth, db };
