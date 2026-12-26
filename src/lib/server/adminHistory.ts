import { FieldPath, Timestamp } from "firebase-admin/firestore";

/**
 * Histórico do Admin por cursor: lê só o que a página precisa, na ordem de criação do pedido (`data`,
 * que não muda quando o status muda, então um pedido não pula nem repete entre páginas).
 * Registros antigos com `data` em outro formato, ou sem data, vêm depois, em etapas próprias.
 */
export const HISTORY_PAGE_SIZE = 20;
export const HISTORY_BATCH = 40;
export const HISTORY_MAX_READS = 400;

type Phase = "ts" | "str" | "num" | "none";
const NEXT: Record<Phase, Phase | null> = { ts: "str", str: "num", num: "none", none: null };
type Cursor = { p: Phase; id?: string; s?: number; n?: number; v?: string | number };
type Doc = FirebaseFirestore.QueryDocumentSnapshot;

export function encodeHistoryCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}
export function decodeHistoryCursor(value: string | null): Cursor {
  if (!value) return { p: "ts" };
  try {
    const c = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Cursor;
    if (!(c.p in NEXT) || (c.id !== undefined && (typeof c.id !== "string" || !c.id || c.id.includes("/")))) return { p: "ts" };
    return c;
  } catch { return { p: "ts" }; }
}

const FLOOR: Record<Exclude<Phase, "none">, () => unknown> = { ts: () => Timestamp.fromMillis(0), str: () => "", num: () => -Number.MAX_VALUE };
const typed = (orders: FirebaseFirestore.CollectionReference, p: Exclude<Phase, "none">) => orders.where("data", ">=", FLOOR[p]());

function query(orders: FirebaseFirestore.CollectionReference, cursor: Cursor): FirebaseFirestore.Query {
  if (cursor.p === "none") {
    const base = orders.orderBy(FieldPath.documentId());
    return cursor.id ? base.startAfter(cursor.id) : base;
  }
  const base = typed(orders, cursor.p).orderBy("data", "desc").orderBy(FieldPath.documentId(), "desc");
  if (!cursor.id) return base;
  const value = cursor.p === "ts" ? new Timestamp(cursor.s ?? 0, cursor.n ?? 0) : cursor.v;
  return base.startAfter(value, cursor.id);
}
function after(p: Phase, doc: Doc): Cursor {
  if (p === "none") return { p, id: doc.id };
  const data = doc.data().data;
  return p === "ts" ? { p, id: doc.id, s: data.seconds, n: data.nanoseconds } : { p, id: doc.id, v: data };
}
const undated = (value: unknown) => !(value instanceof Timestamp) && typeof value !== "string" && typeof value !== "number";

/** Só varre por ID quando existe mesmo algum pedido sem data utilizável. */
async function hasUndated(orders: FirebaseFirestore.CollectionReference): Promise<boolean> {
  const count = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count;
  const [all, ts, str, num] = await Promise.all([count(orders), count(typed(orders, "ts")), count(typed(orders, "str")), count(typed(orders, "num"))]);
  return all > ts + str + num;
}

export async function readHistoryPage(orders: FirebaseFirestore.CollectionReference, cursorValue: string | null, isTerminal: (status: unknown) => boolean) {
  let cursor: Cursor | null = decodeHistoryCursor(cursorValue);
  const found: Doc[] = [];
  let scanned = 0;
  while (cursor && found.length < HISTORY_PAGE_SIZE && scanned < HISTORY_MAX_READS) {
    if (cursor.p === "none" && !cursor.id && !(await hasUndated(orders))) { cursor = null; break; }
    const page = await query(orders, cursor).limit(HISTORY_BATCH).get();
    scanned += page.docs.length;
    let used = 0;
    for (const doc of page.docs as Doc[]) {
      used += 1;
      const data = doc.data();
      if (isTerminal(data.status) && (cursor.p !== "none" || undated(data.data))) found.push(doc);
      if (found.length === HISTORY_PAGE_SIZE) break;
    }
    const last = page.docs[used - 1] as Doc | undefined;
    if (used === page.docs.length && page.docs.length < HISTORY_BATCH) {
      const next: Phase | null = NEXT[cursor.p];
      cursor = next ? { p: next } : null;
    } else if (last) cursor = after(cursor.p, last);
  }
  return { docs: found, cursor: cursor ? encodeHistoryCursor(cursor) : null, hasMore: cursor !== null, scanned };
}
