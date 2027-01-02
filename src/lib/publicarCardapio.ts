"use client";
import { auth } from "@/lib/firebase";

/** Depois de salvar direto no banco: avisa o servidor para o público deixar de ver a cópia antiga. Nunca falha o salvamento. */
export async function publicarMudancaNoSite() {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch("/api/admin/publicar-cardapio", { method: "POST", headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  } catch (error) {
    console.warn("[admin/publicar] a cópia pública expira sozinha em poucos minutos", error);
  }
}
