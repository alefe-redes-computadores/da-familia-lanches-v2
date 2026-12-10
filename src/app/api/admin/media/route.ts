import { NextRequest,NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { CATALOG_PRODUCTS_COLLECTION,CATALOG_ADDONS_COLLECTION } from "@/lib/catalog";
import { CATALOG_CATEGORIES_COLLECTION } from "@/lib/catalogCategories";
import { DEFAULT_VISUAL_CAMPAIGNS } from "@/lib/visualCampaigns";
import { listR2Media,listGitHubMedia } from "@/lib/integration/server/r2Media";
import { mediaInventory } from "@/lib/mediaInventory";
import { campaignMediaReferences } from "@/lib/mediaRetirement";
import { CAMPAIGN_HISTORY_DOC } from "@/lib/campaignRevision";
import { MEDIA_RETIREMENT_COLLECTION } from "@/lib/integration/server/mediaRetirementQueue";
export const runtime="nodejs",dynamic="force-dynamic";
const noStore={"Cache-Control":"no-store"};
export async function GET(request:NextRequest){
  try{
    const bearer=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"").trim();
    if(!bearer)return NextResponse.json({ok:false,error:"AUTH_REQUIRED"},{status:401,headers:noStore});
    const user=await adminAuth.verifyIdToken(bearer,true).catch(()=>null);
    if(!user||!isAdminEmail(user.email))return NextResponse.json({ok:false,error:"AUTH_REQUIRED"},{status:401,headers:noStore});
    const [r2,github,products,addons,categories,campaigns,history,operation,retired]=await Promise.all([
      listR2Media(),listGitHubMedia(),
      adminDb.collection(CATALOG_PRODUCTS_COLLECTION).limit(501).get(),
      adminDb.collection(CATALOG_ADDONS_COLLECTION).limit(501).get(),
      adminDb.collection(CATALOG_CATEGORIES_COLLECTION).limit(501).get(),
      adminDb.doc("settings/visualCampaigns").get(),
      adminDb.doc(CAMPAIGN_HISTORY_DOC).get(),
      adminDb.doc("settings/loja").get(),
      process.env.DFL_MEDIA_RETIREMENT_ENABLED==="true"?adminDb.collection(MEDIA_RETIREMENT_COLLECTION).limit(501).get():Promise.resolve(null)
    ]);
    const refs:string[]=[];
    for(const snap of [products,addons,categories])for(const doc of snap.docs){const data=doc.data();for(const key of ["image","imageUrl","banner","bannerDesktop","bannerMobile"])if(typeof data[key]==="string")refs.push(data[key])}
    const items=campaigns.exists?campaigns.data()?.items:DEFAULT_VISUAL_CAMPAIGNS;
    const current=campaignMediaReferences(items),previous=campaignMediaReferences(history.exists?history.data()?.items:[]);
    const operational=operation.data()?.operationalNotice;
    const operationalImage=operational?.image;
    const operationalComplete=operational==null||(typeof operational==="object"&&!Array.isArray(operational)&&(operationalImage==null||typeof operationalImage==="string"));
    if(typeof operationalImage==="string"&&operationalImage)refs.push(operationalImage);
    const validCampaigns=current.complete&&previous.complete&&operationalComplete;
    refs.push(...current.references,...previous.references);
    const retiredKeys=retired?.docs.map(d=>d.data()?.key).filter((k):k is string=>typeof k==="string")||[];
    const inventory=mediaInventory(r2,github,refs,validCampaigns&&[products,addons,categories].every(x=>x.size<501),retiredKeys,!!retired&&retired.size<501);
    return NextResponse.json({ok:true,...inventory},{headers:noStore});
  }catch{return NextResponse.json({ok:false,error:"MEDIA_INVENTORY_UNAVAILABLE"},{status:503,headers:noStore})}
}
