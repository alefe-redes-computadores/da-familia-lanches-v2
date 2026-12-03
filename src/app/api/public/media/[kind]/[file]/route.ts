import { readPublicMedia, validMediaKey } from "@/lib/integration/server/r2Media";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: {params: Promise<{kind:string;file:string}>}) {
  const {kind,file} = await context.params;
  const key = kind + "/" + file;
  if (!validMediaKey(key)) return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
  const result = await readPublicMedia(key);
  if (!result) return new Response(null,{status:503,headers:{"Cache-Control":"no-store","Retry-After":"30"}});
  return new Response(new Uint8Array(result.bytes),{status:200,headers:{
    "Content-Type":"image/webp","Content-Length":String(result.bytes.length),
    "X-Content-Type-Options":"nosniff","Cache-Control":"public, max-age=86400, s-maxage=604800, immutable",
  }});
}
