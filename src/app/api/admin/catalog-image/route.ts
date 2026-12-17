import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { storeRedundantMedia, validWebpBytes } from "@/lib/integration/server/r2Media";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { isAdminEmail } from "@/lib/adminAuthorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OWNER = process.env.DFL_GITHUB_OWNER?.trim() || "alefe-redes-computadores";
const REPO = process.env.DFL_GITHUB_REPO?.trim() || "da-familia-lanches-v2";
const BRANCH = process.env.DFL_GITHUB_BRANCH?.trim() || "main";
const TOKEN = process.env.DFL_GITHUB_TOKEN?.trim() || "";
const MAX_BYTES = 640 * 1024;
const MAX_THUMB_BYTES = 64 * 1024;
const ALLOWED = new Set(["image/webp"]);

function safeStem(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56) || "produto";
}

function extension() { return "webp"; }
function publicUrlFor(path: string) { return `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${path}`; }

async function authenticate(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!bearer) return null;
  const decoded = await adminAuth.verifyIdToken(bearer, true);
  return isAdminEmail(decoded.email) ? decoded : null;
}

async function github(path: string, init?: RequestInit) {
  return fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}${!init?.method || init.method === "GET" ? "?ref="+encodeURIComponent(BRANCH) : ""}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
}

export async function POST(request: NextRequest) {
  try {
    const decoded = await authenticate(request);
    if (!decoded) return NextResponse.json({ ok: false, error: "AUTH_REQUIRED" }, { status: 401 });
    if (process.env.DFL_R2_MEDIA_ENABLED !== "true" && !TOKEN) return NextResponse.json({ ok: false, error: "GITHUB_UPLOAD_NOT_CONFIGURED" }, { status: 503 });

    const form = await request.formData();
    const candidate = form.get("file");
    const isThumb = form.get("variant") === "thumb";
    // Miniatura: sufixo "-t" dentro do limite de 56 caracteres da chave; o hash continua sendo o dos proprios bytes.
    const productId = isThumb ? `${safeStem(String(form.get("productId") || "produto")).slice(0, 54).replace(/-+$/, "")}-t` : safeStem(String(form.get("productId") || "produto"));
    if (!(candidate instanceof File)) return NextResponse.json({ ok: false, error: "IMAGE_REQUIRED" }, { status: 400 });
    if (!ALLOWED.has(candidate.type)) return NextResponse.json({ ok: false, error: "IMAGE_TYPE_INVALID" }, { status: 415 });
    if (!candidate.size || candidate.size > (isThumb ? MAX_THUMB_BYTES : MAX_BYTES)) return NextResponse.json({ ok: false, error: "IMAGE_SIZE_INVALID" }, { status: 413 });

    const bytes = Buffer.from(await candidate.arrayBuffer());
    const digest = createHash("sha256").update(bytes).digest("hex").slice(0, process.env.DFL_R2_MEDIA_ENABLED === "true" ? 64 : 12);
    const mediaCategory = String(form.get("mediaCategory")||"");
    const prefix = process.env.DFL_R2_MEDIA_ENABLED === "true" && process.env.DFL_MEDIA_PREFIX_V3 === "true"
      ? (mediaCategory==="combos"||mediaCategory==="promocoes"||productId.startsWith("combo-")?"combos":"produtos") : "catalog";
    const path = prefix === "catalog" ? `public/img/catalog/${productId}-${digest}.${extension()}` : `public/img/${prefix}/${productId}-${digest}.${extension()}`;
    const key = path.slice("public/img/".length);
    if (!validWebpBytes(bytes)) return NextResponse.json({ok:false,error:"IMAGE_TYPE_INVALID"},{status:415});
    if (process.env.DFL_R2_MEDIA_ENABLED === "true") {
      const saved = await storeRedundantMedia(key,bytes);
      if (!saved.ok) return NextResponse.json(saved,{status:503,headers:{"Cache-Control":"no-store"}});
      return NextResponse.json({ok:true,path:saved.url,reused:saved.reused,redundancy:"verified"},{headers:{"Cache-Control":"no-store"}});
    }
    const result = (reused: boolean) => NextResponse.json({ok:true,path:publicUrlFor(path),reused,redundancy:"legacy-only"},{headers:{"Cache-Control":"no-store"}});
    const existing = await github(path);
    if (existing.ok) {
      return result(true);
    }
    if (existing.status !== 404) {
      return NextResponse.json({ ok: false, error: "GITHUB_LOOKUP_FAILED" }, { status: 502 });
    }
    const body = {
      message: `catalog: add image ${productId}-${digest}`,
      content: bytes.toString("base64"),
      branch: BRANCH,
    };

    const saved = await github(path, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!saved.ok) {
      const detail = await saved.text().catch(() => "");
      console.error("[catalog-image] github write failed", saved.status, detail.slice(0, 500));
      return NextResponse.json({ ok: false, error: "GITHUB_WRITE_FAILED" }, { status: 502 });
    }

    return result(false);
  } catch (error) {
    console.error("[api/admin/catalog-image]", error);
    return NextResponse.json({ ok: false, error: "CATALOG_IMAGE_UPLOAD_FAILED" }, { status: 500 });
  }
}
