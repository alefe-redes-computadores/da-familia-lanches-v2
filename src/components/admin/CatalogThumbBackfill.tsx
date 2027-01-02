"use client";

import { adminErrorMessage } from "@/lib/adminErrorMessage";
import { plural } from "@/lib/plural";
import { DflButton } from "@/components/ui/DflButton";
import { DflNotice } from "@/components/ui/DflNotice";
import styles from "./CatalogThumbBackfill.module.css";
import { useMemo, useRef, useState } from "react";
import type { Product } from "@/data/products";
import { auth } from "@/lib/firebase";
import { CatalogMutationError, mutateCatalog } from "@/lib/adminCatalogClient";
import { prepareCatalogThumb } from "@/lib/catalogImageClient";
import { thumbBackfillCandidates, thumbBackfillSource } from "@/lib/catalogThumbBackfill";

type Preview = { id: string; name: string; image: string; file: File; url: string };
type Props = { products: Product[]; source: string };

const kb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Gera miniaturas dos produtos que ainda não têm. Fase 1 só calcula (nada é gravado); fase 2 grava após confirmação. */
export function CatalogThumbBackfill({ products, source }: Props) {
  const candidates = useMemo(() => thumbBackfillCandidates(products), [products]);
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [busy, setBusy] = useState<"" | "prepare" | "save">("");
  const [progress, setProgress] = useState("");
  const [feedback, setFeedback] = useState("");
  // Produtos cuja miniatura ja foi gravada nesta tela: uma repeticao apos falha pula esses e continua nos faltantes.
  const savedIds = useRef<Set<string>>(new Set());
  if (source !== "hybrid" || (!candidates.length && !previews.length && !feedback)) return null;

  const release = (list: Preview[]) => list.forEach(item => URL.revokeObjectURL(item.url));

  const prepare = async () => {
    setBusy("prepare"); setFeedback(""); release(previews); setPreviews([]);
    const out: Preview[] = [];
    try {
      for (const [index, product] of candidates.entries()) {
        setProgress(`Preparando ${index + 1} de ${candidates.length}: ${product.name}`);
        const response = await fetch(thumbBackfillSource(product.image), { cache: "force-cache" });
        if (!response.ok) throw new Error(`Não consegui ler a foto de ${product.name}.`);
        const blob = await response.blob();
        const file = new File([blob], `${product.id}.webp`, { type: "image/webp" });
        const thumb = await prepareCatalogThumb(file);
        out.push({ id: product.id, name: product.name, image: product.image, file: thumb, url: URL.createObjectURL(thumb) });
      }
      setPreviews(out);
      setFeedback(`${out.length} miniaturas prontas (${kb(out.reduce((sum, item) => sum + item.file.size, 0))} no total). Nada foi gravado ainda.`);
    } catch (error) {
      release(out);
      setFeedback(adminErrorMessage(error, "Não foi possível preparar as miniaturas."));
    } finally { setBusy(""); setProgress(""); }
  };

  const save = async () => {
    if (!previews.length) return;
    setBusy("save"); setFeedback("");
    let done = 0, skipped = 0;
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) throw new Error("Sua sessão expirou. Entre novamente no Admin.");
      const token = await user.getIdToken();
      const pending = previews.filter(item => !savedIds.current.has(item.id));
      skipped = previews.length - pending.length;
      for (const item of pending) {
        setProgress(`Gravando ${done + 1} de ${pending.length}: ${item.name}`);
        const form = new FormData();
        form.set("file", item.file);
        form.set("productId", item.id);
        form.set("variant", "thumb");
        const response = await fetch("/api/admin/catalog-image", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
        const payload = await response.json().catch(() => null) as { ok?: boolean; path?: string } | null;
        if (!response.ok || !payload?.ok || !payload.path) throw new Error(`Falha ao enviar a miniatura de ${item.name}.`);
        try {
          await mutateCatalog({ action: "setThumbImage", id: item.id, data: { image: item.image, thumbImage: payload.path } });
        } catch (error) {
          // O servidor recusa quando o produto ja tem miniatura (gravada antes de uma interrupcao) ou a foto mudou: nada foi alterado, segue para o proximo.
          if (error instanceof CatalogMutationError && error.code === "THUMB_STALE") { savedIds.current.add(item.id); skipped += 1; continue; }
          throw error;
        }
        savedIds.current.add(item.id);
        done += 1;
      }
      release(previews); setPreviews([]); savedIds.current.clear();
      setFeedback(`${done} miniaturas gravadas${skipped ? ` (${skipped} já estavam prontas ou mudaram e foram ignoradas)` : ""}. Os cards pequenos já usam a versão leve.`);
    } catch (error) {
      // Mostra so o que falta gravar; as ja gravadas saem da lista.
      const remaining = previews.filter(item => !savedIds.current.has(item.id));
      release(previews.filter(item => savedIds.current.has(item.id)));
      setPreviews(remaining);
      setFeedback(`${done} gravadas antes da falha. ${adminErrorMessage(error, "Não foi possível gravar.")} Restam ${remaining.length}: toque em Gravar de novo para continuar.`);
    } finally { setBusy(""); setProgress(""); }
  };

  return <section aria-label="Miniaturas dos produtos" className={styles.card}>
    <div className={styles.head}><strong>Miniaturas dos produtos</strong><small>{plural(candidates.length, "produto", "produtos")} sem miniatura. A página fica mais leve para quem usa dados móveis; a foto grande não muda.</small></div>
    {previews.length > 0 && <div className={styles.previews} aria-label="Prévia das miniaturas">{previews.map(item => <figure key={item.id} className={styles.thumb}><img src={item.url} alt={item.name} width={72} height={54} className={styles.thumbImg} /><figcaption>{kb(item.file.size)}</figcaption></figure>)}</div>}
    <div className={styles.actions}>
      <DflButton variant="secondary" disabled={Boolean(busy) || !candidates.length} onClick={() => void prepare()}>{previews.length ? "Preparar de novo" : "Preparar prévia"}</DflButton>
      {previews.length > 0 && <DflButton variant="primary" disabled={Boolean(busy)} onClick={() => void save()}>Gravar {previews.length} miniaturas</DflButton>}
    </div>
    {(progress || feedback) && <DflNotice surface="dark" tone={progress ? "info" : /falha|não foi|erro/i.test(feedback) ? "error" : "success"}>{progress || feedback}</DflNotice>}
  </section>;
}
