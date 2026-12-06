import {NextRequest,NextResponse} from "next/server";
import {unsubscribe} from "@/lib/customerEmail/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(status:number)=>new NextResponse(null,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
// A GET, preview bot or crawler must never unsubscribe anyone.
export async function POST(req:NextRequest){
 const token=req.nextUrl.searchParams.get("token");
 if(!token||token.length>1000)return reply(400);
 const contentType=req.headers.get("content-type")||"";
 if(!/^(application\/x-www-form-urlencoded|multipart\/form-data)(?:;|$)/i.test(contentType))return reply(415);
 try{
  const length=Number(req.headers.get("content-length")||0);
  if(length>4096)return reply(413);
  const reader=req.body?.getReader();
  if(!reader)return reply(400);
  const chunks:Uint8Array[]=[];let size=0;
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4096){await reader.cancel();return reply(413);}chunks.push(part.value);}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const form=await new Request("https://dafamilialanches.com.br",{method:"POST",headers:{"content-type":contentType},body:bytes}).formData();
  if(form.get("List-Unsubscribe")!=="One-Click")return reply(400);
  return reply(await unsubscribe(token)?204:400);
 }catch{return reply(503);}
}
