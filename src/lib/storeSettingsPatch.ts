import type {StoreSettings} from "./storeSchedule";
export const STORE_EDIT_FIELDS=["mode","schedule","exceptions","testAllowedEmails","platformReplyEnabled","platformReplyDelaySeconds"] as const;
export type StoreEditField=typeof STORE_EDIT_FIELDS[number];
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function storeSettingsPatch(expected:StoreSettings,next:StoreSettings,actual:StoreSettings,fields:readonly StoreEditField[]){
 const patch:Partial<StoreSettings>={};
 for(const field of new Set(fields)){
  if(equal(expected[field],next[field]))continue;
  if(!equal(expected[field],actual[field])&&!equal(next[field],actual[field]))throw Error("STORE_SETTINGS_CONFLICT");
  if(!equal(next[field],actual[field]))Object.assign(patch,{[field]:next[field]});
 }
 return patch;
}
