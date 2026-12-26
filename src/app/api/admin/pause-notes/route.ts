import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { pauseNote } from "@/lib/pauseNote";

/** Motivo e previsão de volta de item pausado. Só o painel lê e grava (coleção sem acesso pelo cliente). */
const notes = () => adminDb.collection("admin_pause_notes");
const unauthorized = () => NextResponse.json({ ok: false, error: "AUTH_REQUIRED" }, { status: 401 });

async function admin(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!bearer) return false;
  try { return isAdminEmail((await adminAuth.verifyIdToken(bearer, true)).email); } catch { return false; }
}

export async function GET(request: NextRequest) {
  if (!(await admin(request))) return unauthorized();
  const snapshot = await notes().limit(200).get();
  return NextResponse.json({ ok: true, notes: Object.fromEntries(snapshot.docs.map((doc) => [doc.id, pauseNote(doc.data())]).filter(([, note]) => note)) }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  if (!(await admin(request))) return unauthorized();
  const body = await request.json().catch(() => null) as { id?: unknown; reason?: unknown; returnOn?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(id)) return NextResponse.json({ ok: false, error: "ID_REQUIRED" }, { status: 400 });
  const note = pauseNote(body);
  if (note) await notes().doc(id).set({ ...note, updatedAt: new Date().toISOString() });
  else await notes().doc(id).delete();
  return NextResponse.json({ ok: true, note });
}
