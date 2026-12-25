"use client";
import { BaoNote } from "@/components/ui/BaoNote";
import { GoogleMark } from "@/components/auth/GoogleMark";

import { useState } from "react";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { ensureUserBaseProfile } from "@/lib/userProfile";
import { ModalBase } from "@/components/ui/ModalBase";
import { useUIStore, type ModalType } from "@/store/ui";
import { DflNotice } from "@/components/ui/DflNotice";
import styles from "./LoginModal.module.css";
import { Gift, Receipt } from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";

type LoginData = { returnTo?: ModalType } | null;

export function LoginModal() {
  const closeModal = useUIStore((s) => s.closeModal);
  const openModal = useUIStore((s) => s.openModal);
  const modalData = useUIStore((s) => s.modalData) as LoginData;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const credential = await signInWithPopup(auth, provider);
      try {
        await ensureUserBaseProfile(credential.user);
      } catch (profileError) {
        console.warn("Login concluído, mas o perfil não pôde ser preparado:", profileError);
      }

      const returnTo = modalData?.returnTo;
      if (returnTo && returnTo !== "login") {
        openModal(returnTo);
      } else {
        closeModal();
      }
    } catch (err) {
      console.error("Erro no login Google:", err);
      setError("Não foi possível entrar agora. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalBase title="Entrar na Da Família" onClose={closeModal}>
      <div className={styles.wrap}>
        <div className={styles.brand}><BrandMark /></div>
        <div className={styles.copy}>
          <h3>Seus pedidos e seu histórico em um só lugar.</h3>
          <p>Use sua conta Google. Sua sacola continua intacta e, ao entrar, você volta exatamente para a etapa que estava fazendo.</p>
        </div>

        <ul className={styles.benefits} aria-label="Com a conta você tem">
          <li><Receipt size={20} aria-hidden="true"/>Acompanhar e repetir pedidos em qualquer aparelho</li>
          <li><Gift size={20} aria-hidden="true"/>Somar na fidelidade da família</li>
        </ul>

        {error && <DflNotice tone="error">{error}</DflNotice>}

        <button className={styles.google} type="button" onClick={handleGoogleLogin} disabled={loading}>
          <GoogleMark/>
          {loading ? "Conectando..." : "Continuar com Google"}
        </button>

        <BaoNote tone="light" headline="Não precisa criar uma conta agora." action={{ label: "Continuar sem conta", onClick: closeModal }}><p>Você pode continuar escolhendo seu lanche e entrar depois, se preferir.</p></BaoNote>
      </div>
    </ModalBase>
  );
}
