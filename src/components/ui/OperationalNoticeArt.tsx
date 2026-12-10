"use client";
import {useState} from "react";
import {validCampaignImage} from "@/lib/visualCampaigns";
import {legacyMediaBackup,mediaFallbacks} from "@/lib/legacyMediaReference";
import {resilientMediaSource,cdnReadCandidates} from "@/lib/mediaReference";
/** Optional decorative neutral image. Exhausted sources disappear, never obscure the facts. */
export function OperationalNoticeArt({source}:{source:string}){
 const [step,setStep]=useState(0);
 if(!source||!validCampaignImage(source))return null;
 const backup=legacyMediaBackup(source);
 const candidates=cdnReadCandidates(mediaFallbacks(resilientMediaSource(backup),backup,source),backup);
 if(step>=candidates.length)return null;
 return <img src={candidates[step]} alt="" aria-hidden="true" loading="lazy" decoding="async" onError={()=>setStep(i=>i+1)}/>;
}
