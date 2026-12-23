"use client";
import { GoogleMark } from "@/components/auth/GoogleMark";

import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getRedirectResult,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { BrandMark } from "@/components/ui/BrandMark";
import styles from "./AdminAuthGate.module.css";

type Props = {
  deniedEmail?: string | null;
};

function getAuthCode(error: unknown) {
  if (!error || typeof error !== "object") return "";

  const code = (error as { code?: unknown }).code;

  return typeof code === "string" ? code : "";
}

function authMessage(code: string) {
  switch (code) {
    case "auth/unauthorized-domain":
      return "Este domínio ainda não está autorizado no Firebase Authentication.";

    case "auth/popup-blocked":
      return "O navegador bloqueou a janela do Google.";

    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Login cancelado.";

    case "auth/network-request-failed":
      return "Falha de conexão. Verifique a internet e tente novamente.";

    case "auth/operation-not-allowed":
      return "O login com Google está desativado no Firebase Authentication.";

    default:
      return "Não foi possível entrar no painel agora.";
  }
}

function createGoogleProvider() {
  const provider = new GoogleAuthProvider();

  provider.setCustomParameters({
    prompt: "select_account",
  });

  return provider;
}

export function AdminAuthGate({
  deniedEmail,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState("");

  const adminHost =
    typeof window !== "undefined" &&
    window.location.hostname ===
      "admin.dafamilialanches.com.br";

  useEffect(() => {
    void setPersistence(auth, browserLocalPersistence)
      .then(() => getRedirectResult(auth))
      .catch((error) => {
        const code = getAuthCode(error);

        console.error(
          "[admin-auth] redirect-result",
          code,
          error,
        );

        setErrorCode(code || "auth/unknown");
      });
  }, []);

  const login = async () => {
    if (loading) return;

    setLoading(true);
    setErrorCode("");

    try {
      await signInWithPopup(
        auth,
        createGoogleProvider(),
      );

      haptic("success");
    } catch (error) {
      const code = getAuthCode(error);

      console.error(
        "[admin-auth] popup",
        code,
        error,
      );

      if (code === "auth/popup-blocked") {
        try {
          await signInWithRedirect(
            auth,
            createGoogleProvider(),
          );

          return;
        } catch (redirectError) {
          const redirectCode =
            getAuthCode(redirectError);

          console.error(
            "[admin-auth] redirect-start",
            redirectCode,
            redirectError,
          );

          setErrorCode(
            redirectCode ||
              code ||
              "auth/unknown",
          );

          haptic("error");
        }
      } else {
        setErrorCode(
          code ||
            "auth/unknown",
        );

        haptic("error");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.brand}>
          <div className={styles.logo}>
            <BrandMark />
          </div>

          <div>
            <small>
              DA FAMÍLIA LANCHES
            </small>

            <strong>
              Central administrativa
            </strong>
          </div>
        </header>

        {deniedEmail ? (
          <>
            <span className={styles.denied}>
              ACESSO NEGADO
            </span>

            <h1>
              Esta conta não possui
              permissão administrativa.
            </h1>

            <p>
              {deniedEmail}
            </p>

            <button
              className={styles.google}
              type="button"
              onClick={login}
              disabled={loading}
            >
              {loading
                ? "Trocando conta..."
                : "Entrar com outra conta Google"}
            </button>
          </>
        ) : (
          <>
            <span className={styles.kicker}>
              ACESSO RESTRITO
            </span>

            <h1>
              Entre para abrir a operação
              da loja.
            </h1>

            <p>
              Use uma conta Google autorizada.
              Os dados administrativos só são
              carregados depois da autenticação.
            </p>

            <button
              className={styles.google}
              type="button"
              onClick={login}
              disabled={loading}
            >
              <GoogleMark/>

              {loading
                ? "Conectando..."
                : "Continuar com Google"}
            </button>
          </>
        )}

        {errorCode && (
          <div
            className={styles.error}
            role="alert"
          >
            <strong>
              {authMessage(errorCode)}
            </strong>

            <code>
              {errorCode}
            </code>

            {errorCode ===
              "auth/unauthorized-domain" &&
              adminHost && (
                <p>
                  Adicione
                  {" "}
                  <b>
                    admin.dafamilialanches.com.br
                  </b>
                  {" "}
                  em Firebase Console →
                  Authentication → Settings →
                  Authorized domains.
                </p>
              )}
          </div>
        )}

        <footer className={styles.host}>
          <span>
            Domínio
          </span>

          <strong>
            {adminHost
              ? "admin.dafamilialanches.com.br"
              : "rota administrativa"}
          </strong>
        </footer>
      </section>
    </main>
  );
}
