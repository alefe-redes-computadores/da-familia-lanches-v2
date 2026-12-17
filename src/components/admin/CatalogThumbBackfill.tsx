"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/data/products";
import { auth } from "@/lib/firebase";
import { mutateCatalog } from "@/lib/adminCatalogClient";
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
      setFeedback(error instanceof Error ? error.message : "Não foi possível preparar as miniaturas.");
    } finally { setBusy(""); setProgress(""); }
  };

  const save = async () => {
    if (!previews.length) return;
    setBusy("save"); setFeedback("");
    let done = 0;
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) throw new Error("Sua sessão expirou. Entre novamente no Admin.");
      const token = await user.getIdToken();
      for (const item of previews) {
        setProgress(`Gravando ${done + 1} de ${previews.length}: ${item.name}`);
        const form = new FormData();
        form.set("file", item.file);
        form.set("productId", item.id);
        form.set("variant", "thumb");
        const response = await fetch("/api/admin/catalog-image", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
        const payload = await response.json().catch(() => null) as { ok?: boolean; path?: string } | null;
        if (!response.ok || !payload?.ok || !payload.path) throw new Error(`Falha ao enviar a miniatura de ${item.name}.`);
        await mutateCatalog({ action: "setThumbImage", id: item.id, data: { image: item.image, thumbImage: payload.path } });
        done += 1;
      }
      release(previews); setPreviews([]);
      setFeedback(`${done} miniaturas gravadas. Os cards pequenos já usam a versão leve.`);
    } catch (error) {
      setFeedback(`${done} gravadas antes da falha. ${error instanceof Error ? error.message : "Não foi possível gravar."} Pode repetir: só faltantes são processados.`);
    } finally { setBusy(""); setProgress(""); }
  };

  return <section aria-label="Miniaturas dos produtos" style={{ margin: "14px 0", padding: 14, borderRadius: 14, border: "1px solid rgba(128,128,128,.3)", display: "grid", gap: 10 }}>
    <div><strong>Miniaturas dos produtos</strong><br /><small>{candidates.length} produto(s) sem miniatura. A página fica mais leve para quem usa dados móveis; a foto grande não muda.</small></div>
    {previews.length > 0 && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} aria-label="Prévia das miniaturas">{previews.map(item => <figure key={item.id} style={{ margin: 0, width: 72, textAlign: "center" }}><img src={item.url} alt={item.name} width={72} height={54} style={{ objectFit: "cover", borderRadius: 8 }} /><figcaption style={{ fontSize: 10 }}>{kb(item.file.size)}</figcaption></figure>)}</div>}
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="button" disabled={Boolean(busy) || !candidates.length} onClick={() => void prepare()}>{previews.length ? "Preparar de novo" : "Preparar prévia"}</button>
      {previews.length > 0 && <button type="button" disabled={Boolean(busy)} onClick={() => void save()}>Gravar {previews.length} miniaturas</button>}
    </div>
    {(progress || feedback) && <small role="status" aria-live="polite">{progress || feedback}</small>}
  </section>;
}
