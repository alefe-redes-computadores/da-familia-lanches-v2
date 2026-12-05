import "server-only";
let nextAttempt=0;
export async function ensurePlatformReplyWebhook(host:string){
 if(process.env.VERCEL_ENV!=="production"||host!=="dafamilialanches.vercel.app"||Date.now()<nextAttempt)return;
 nextAttempt=Date.now()+10*60_000;
 const token=process.env.DFL_MESSAGING_WORKER_TOKEN?.trim();
 const url=process.env.DFL_MESSAGING_WORKER_URL?.trim();
 const expected="https://bwggczkzsqcdeayyysmx.supabase.co/functions/v1/dfl-messaging-worker";
 if(!token||url!==expected){console.info("[platform-reply-setup] not_configured");return;}
 try{
   const res=await fetch("https://bwggczkzsqcdeayyysmx.supabase.co/functions/v1/dfl-platforms-autoreply",{method:"POST",headers:{"content-type":"application/json","x-dfl-messaging-worker-token":token},body:JSON.stringify({action:"setup"}),cache:"no-store",signal:AbortSignal.timeout(24000),redirect:"error"});
   const data=await res.json();
   const codes=["ready","mode_off","existing_webhook_preserved","setup_unverified","provider_unavailable","wrong_instance","not_configured","schema_unavailable"];
   console.info("[platform-reply-setup]",codes.includes(data?.code)?data.code:"setup_unverified");
 }catch{console.info("[platform-reply-setup] provider_unavailable");}
}
