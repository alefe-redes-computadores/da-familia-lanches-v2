import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { canonical, changedFields, describeChanges, historySnapshot, HISTORY_COLLECTION, HISTORY_TARGETS, isHistoryTarget, isRestorable, type HistoryTarget } from "@/lib/changeHistory";

import { BAO_KNOWLEDGE_PUBLIC, normalizeBaoKnowledge, publicBaoKnowledge } from "@/lib/baoKnowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const claimsOf = async (request: NextRequest) => {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!bearer) return null;
  try { return await adminAuth.verifyIdToken(bearer, true); } catch { return null; }
};
const entries = (target: HistoryTarget) => adminDb.collection(HISTORY_COLLECTION).doc(target).collection("entries");

export async function GET(request: NextRequest) {
  const claims = await claimsOf(request);
  if (!claims || !(await isAdminReader(claims))) return json({ ok: false, error: "UNAUTHORIZED" }, 401);
  const target = request.nextUrl.searchParams.get("target");
  if (!isHistoryTarget(target)) return json({ ok: false, error: "INVALID_TARGET" }, 400);
  const [list, live] = await Promise.all([entries(target).orderBy("at", "desc").limit(8).get(), adminDb.doc(HISTORY_TARGETS[target]).get()]);
  const now = canonical(historySnapshot(live.data()));
  return json({
    ok: true,
    entries: list.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id, at: data.at?.toMillis?.() ?? 0, by: String(data.by ?? ""), fields: changedFields(data.before ?? null, data.after ?? null), changes: describeChanges(data.before ?? null, data.after ?? null),
        undone: Boolean(data.revertedAt), reversible: !data.revertedAt && Boolean(data.before) && canonical(historySnapshot(data.after)) === now,
      };
    }),
  });
}

export async function POST(request: NextRequest) {
  // Gravar e desfazer são só do administrador permanente.
  const claims = await claimsOf(request);
  if (!claims || !isAdminEmail(claims.email)) return json({ ok: false, error: "UNAUTHORIZED" }, 401);
  const raw = await request.text();
  if (raw.length > 60_000) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "INVALID_REQUEST" }, 400); }
  const target = body.target;
  if (!isHistoryTarget(target)) return json({ ok: false, error: "INVALID_TARGET" }, 400);
  const ref = adminDb.doc(HISTORY_TARGETS[target]);
  const by = String(claims.email);

  if (body.action === "record") {
    const before = historySnapshot(body.before);
    // O "depois" é o que o servidor lê agora, nunca o que a tela diz.
    const after = historySnapshot((await ref.get()).data());
    if (!after || !isRestorable(after) || (before && !isRestorable(before))) return json({ ok: true, recorded: false });
    if (canonical(before) === canonical(after)) return json({ ok: true, recorded: false });
    await entries(target).add({ before, after, by, at: FieldValue.serverTimestamp() });
    return json({ ok: true, recorded: true });
  }

  if (body.action === "revert") {
    const id = String(body.id ?? "");
    if (!/^[A-Za-z0-9]{1,64}$/.test(id)) return json({ ok: false, error: "INVALID_REQUEST" }, 400);
    const entryRef = entries(target).doc(id);
    const outcome = await adminDb.runTransaction(async (tx) => {
      const [entry, live] = await Promise.all([tx.get(entryRef), tx.get(ref)]);
      const data = entry.data();
      if (!entry.exists || !data?.before || data.revertedAt) return "NOT_REVERSIBLE";
      if (canonical(historySnapshot(live.data())) !== canonical(historySnapshot(data.after))) return "CHANGED_SINCE";
      const legacy = live.data()?.testAllowedEmails;
      tx.set(ref, { ...historySnapshot(data.before), ...(legacy === undefined ? {} : { testAllowedEmails: legacy }), updatedAt: FieldValue.serverTimestamp() });
      // Desfazer o que foi ensinado também refaz a cópia pública, na mesma operação.
      if (target === "baoKnowledge") tx.set(adminDb.doc(BAO_KNOWLEDGE_PUBLIC), { ...publicBaoKnowledge(normalizeBaoKnowledge(data.before)), updatedAt: FieldValue.serverTimestamp() });
      tx.update(entryRef, { revertedAt: FieldValue.serverTimestamp(), revertedBy: by });
      tx.set(entries(target).doc(), { before: data.after, after: data.before, by, at: FieldValue.serverTimestamp() });
      return "OK";
    });
    return outcome === "OK" ? json({ ok: true }) : json({ ok: false, error: outcome }, 409);
  }
  return json({ ok: false, error: "INVALID_REQUEST" }, 400);
}
