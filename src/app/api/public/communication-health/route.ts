import {NextResponse} from "next/server";
import {readLiveHealth} from "@/lib/health/serverLiveHealth";
import {publicCommunicationNotice} from "@/lib/health/liveHealth";
export const runtime="nodejs",dynamic="force-dynamic";
export async function GET(){
 const value=publicCommunicationNotice(await readLiveHealth());
 const remaining=value.validUntil===null?15:Math.max(0,Math.min(15,Math.floor((value.validUntil-Date.now())/1000)));
 return NextResponse.json(value,{headers:{"Cache-Control":"public, max-age=0, s-maxage="+remaining+", must-revalidate","X-Content-Type-Options":"nosniff"}});
}
