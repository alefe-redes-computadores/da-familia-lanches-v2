import "server-only";
import { createHash } from "node:crypto";
import { FieldValue,type Firestore,type Transaction } from "firebase-admin/firestore";
import type { RetirementCandidate } from "@/lib/mediaRetirement";
export const MEDIA_RETIREMENT_COLLECTION="dfl_media_retirement_v1";
/** Review-only tombstones. This module never calls either provider's delete endpoint. */
export function queueMediaRetirement(db:Firestore,tx:Transaction,candidates:RetirementCandidate[]){
 const unique=new Map(candidates.map(c=>[c.key,c]));
 for(const c of unique.values()){
  const id=createHash("sha256").update(c.key).digest("hex");
  tx.set(db.collection(MEDIA_RETIREMENT_COLLECTION).doc(id),{
   key:c.key,referenceType:c.referenceType,referenceId:c.referenceId,state:"pending_review",
   updatedAt:FieldValue.serverTimestamp()
  },{merge:true});
 }
}
