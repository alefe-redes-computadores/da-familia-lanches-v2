// Bounded streaming reader for small customer preference requests.
export async function readBoundedJson(req:Request,maxBytes:number):Promise<{ok:true;value:unknown}|{ok:false;status:400|413|415}>{
 const type=req.headers.get("content-type")||"";
 if(!/^application\/json(?:\s*;|$)/i.test(type))return {ok:false,status:415};
 const raw=req.headers.get("content-length");
 if(raw&&(!/^\d+$/.test(raw)||Number(raw)>maxBytes))return {ok:false,status:413};
 const reader=req.body?.getReader();
 if(!reader)return {ok:false,status:400};
 const chunks:Uint8Array[]=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel().catch(()=>{});return {ok:false,status:413};}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return {ok:true,value:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes))};
 }catch{return {ok:false,status:400};}
 finally{reader.releaseLock();}
}
