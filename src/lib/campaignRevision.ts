import {normalizeCampaignList,type VisualCampaign} from "@/lib/visualCampaigns";
export const CAMPAIGN_HISTORY_DOC="dfl_visual_campaign_history_v1/previous";
export function campaignRevisionPlan(current:VisualCampaign[],next:VisualCampaign[],actual:string,expected:unknown,versioned:boolean){
 if(expected!==undefined&&(typeof expected!=="string"||!(/^[a-f0-9]{64}$/).test(expected)))return "invalid" as const;
 if(JSON.stringify(current)===JSON.stringify(next))return "unchanged" as const;
 if(expected===undefined?versioned:expected!==actual)return "conflict" as const;
 return "write" as const;
}
export function prepareCampaignDraft(items:VisualCampaign[]){
 return normalizeCampaignList(items.map(c=>({...c,showcaseVariants:(c.showcaseVariants??[]).map(v=>({...v,specialDates:v.specialDates.map(s=>s.trim()).filter(Boolean),images:v.images.map(s=>s.trim()).filter(Boolean)}))})));
}
