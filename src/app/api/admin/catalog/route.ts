import { NextRequest,NextResponse } from"next/server";
import { validThumbImage } from "@/lib/catalogThumb";
import { FieldValue } from"firebase-admin/firestore";
import { revalidateTag } from"next/cache";
import { EDGE_TAGS,purgeEdge } from"@/lib/server/edgeCache";
import { adminAuth } from"@/lib/integration/server/adminAuth";
import { adminDb } from"@/lib/integration/server/admin";
import { isAdminEmail } from"@/lib/adminAuthorization";
import { CATALOG_PRODUCTS_COLLECTION,CATALOG_ADDONS_COLLECTION,optimizeLegacyCatalogImage } from"@/lib/catalog";
import { CATALOG_CATEGORIES_COLLECTION } from"@/lib/catalogCategories";
import { addonPolicy } from "@/lib/catalogAddonPolicy";
import { parseAddonGroups, productGroupConfiguration } from "@/lib/catalogModifierGroups";
import { parseCatalogRemovableIngredients } from "@/lib/catalogRemovableIngredients";
import { productRetirement } from "@/lib/mediaRetirement";
import { queueMediaRetirement } from "@/lib/integration/server/mediaRetirementQueue";

export const runtime="nodejs"; export const dynamic="force-dynamic";
const SNAPSHOT_COLLECTION="public_materialized",SNAPSHOT_DOCUMENT="catalog_v1";
const BACKUP_COLLECTION="catalog_backups";
type Raw=Record<string,unknown>;
const cleanString=(v:unknown,max=500)=>typeof v==="string"?v.trim().slice(0,max):"";
const validId=(v:string)=>/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(v);
const boolean=(v:unknown,fallback=false)=>typeof v==="boolean"?v:fallback;
const numericOrNull=(v:unknown)=>v==null?null:finite(v);
const finite=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:null;

async function authenticate(request:NextRequest){
 const bearer=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"").trim()||"";
 if(!bearer)return null; const decoded=await adminAuth.verifyIdToken(bearer,true);
 return isAdminEmail(decoded.email)?decoded:null;
}
function product(data:Raw){
 const name=cleanString(data.name,120);
 const description=cleanString(data.description,1000);
 const image=cleanString(data.image,500);
 const thumbImage=validThumbImage(data.thumbImage);
 const declaredThumb=Object.prototype.hasOwnProperty.call(data,"thumbImage");
 const category=cleanString(data.category,80);
 const price=finite(data.price);
 const oldPrice=numericOrNull(data.oldPrice);
 const sortOrder=numericOrNull(data.sortOrder);
  const upsellUnitPrice=numericOrNull(data.upsellUnitPrice);
  const rawMin=data.minAddonSelections == null ? 0 : data.minAddonSelections;
  const rawMax=data.maxAddonSelections == null ? 20 : data.maxAddonSelections;
  const policy=addonPolicy({minAddonSelections:rawMin as number,maxAddonSelections:rawMax as number});
  if(!policy.valid)throw new Error("ADDON_POLICY_INVALID");
  const addonGroups=parseAddonGroups(data.addonGroups);
  if(!addonGroups.valid || !productGroupConfiguration({addonGroups:addonGroups.groups,minAddonSelections:policy.min,maxAddonSelections:policy.max}).valid) throw new Error("ADDON_GROUP_INVALID");
 if(!name||!description||!image||!category||price==null||price<0)throw new Error("PRODUCT_INVALID");
 if(oldPrice!=null&&(oldPrice<0||oldPrice<=price))throw new Error("PROMOTION_INVALID");

 const addonIds=Array.isArray(data.addonIds)
  ? data.addonIds.map(v=>cleanString(v,100)).filter(Boolean).slice(0,100)
  : null;
 if(addonGroups.groups.some(group=>group.addonIds.some(optionId=>addonIds!==null&&!addonIds.includes(optionId))))throw new Error("ADDON_GROUP_INVALID");
 const detailsItems=Array.isArray(data.detailsItems)
  ? data.detailsItems.map(v=>cleanString(v,300)).filter(Boolean).slice(0,50)
  : [];
 const bundleItems=Array.isArray(data.bundleItems)
  ? data.bundleItems.slice(0,50).map(v=>{
      const x=(v&&typeof v==="object"?v:{}) as Raw;
      const note=cleanString(x.note,200);
      return {
       productId:cleanString(x.productId,100),
       quantity:Math.max(1,Math.min(99,Math.trunc(finite(x.quantity)??1))),
       ...(note?{note}:{})
      };
    }).filter(v=>v.productId)
  : [];

 const has=(key:string)=>Object.prototype.hasOwnProperty.call(data,key);
 const declaredComplete=has("ingredientsComplete"),declaredNoRemovals=has("noRemovalsAllowed");
 const ingredientsComplete=declaredComplete&&data.ingredientsComplete===true;
 const noRemovalsAllowed=declaredNoRemovals&&data.noRemovalsAllowed===true;
 const compositionEligible=category!=="bebidas"&&!bundleItems.length;
 // Declarações explícitas do dono: só valem para lanche com lista de ingredientes e nunca são ligadas sozinhas.
 if((ingredientsComplete||noRemovalsAllowed)&&(!compositionEligible||!detailsItems.length))throw new Error("COMPOSITION_INVALID");
 const declaredRemovals=Object.prototype.hasOwnProperty.call(data,"removableIngredients");
 const removableIngredients=declaredRemovals?parseCatalogRemovableIngredients(data.removableIngredients,detailsItems,category,bundleItems):[];
 if(noRemovalsAllowed&&removableIngredients.length)throw new Error("COMPOSITION_INVALID");
 return {
  name,description,image,category,price,
  ...(declaredThumb?{thumbImage:thumbImage||FieldValue.delete()}:{}),
  oldPrice:oldPrice??FieldValue.delete(),
  disponivel:boolean(data.disponivel,true),
  isSuggestion:boolean(data.isSuggestion),
  promoPlacement:cleanString(data.promoPlacement,40)||"none",
  sortOrder:sortOrder??FieldValue.delete(),
   addonIds:addonIds??FieldValue.delete(),
   minAddonSelections:policy.min,
   maxAddonSelections:policy.max,
   addonGroups:addonGroups.groups.length?addonGroups.groups:FieldValue.delete(),
  detailsTitle:cleanString(data.detailsTitle,200)||FieldValue.delete(),
  detailsItems,
  ...(declaredRemovals?{removableIngredients:removableIngredients.length?removableIngredients:FieldValue.delete()}:{}),
  ...(declaredComplete?{ingredientsComplete:ingredientsComplete?true:FieldValue.delete()}:{}),
  ...(declaredNoRemovals?{noRemovalsAllowed:noRemovalsAllowed?true:FieldValue.delete()}:{}),
  includedExtras:cleanString(data.includedExtras,500)||FieldValue.delete(),
  bundleItems:bundleItems.length?bundleItems:FieldValue.delete(),
  publicSlug:cleanString(data.publicSlug,100)||FieldValue.delete(),
  publicSection:cleanString(data.publicSection,100)||FieldValue.delete(),
  upsellProductId:cleanString(data.upsellProductId,100)||FieldValue.delete(),
  upsellUnitPrice:upsellUnitPrice??FieldValue.delete(),
  updatedAt:FieldValue.serverTimestamp()
 };
}
function thumbOf(value:unknown){return typeof value==="string"?value:undefined}
function addon(data:Raw){
 const name=cleanString(data.name,120),price=finite(data.price);
 if(!name||price==null||price<0)throw new Error("ADDON_INVALID");
 return {...data,name,price,updatedAt:FieldValue.serverTimestamp()};
}
const catalogSnapshot=()=>adminDb.collection(SNAPSHOT_COLLECTION).doc(SNAPSHOT_DOCUMENT);
async function invalidate(){
 // Legacy SEO caches are expired immediately; the authoritative materialized
 // snapshot was already deleted atomically with the actual mutation.
 try{revalidateTag("public-catalog",{expire:0});}catch{/* no cached authority in the current runtime */}
 // Só depois da gravação confirmada: cardápio, vitrine e páginas de produto na borda deixam de valer.
 await purgeEdge(EDGE_TAGS.catalog);
}
export async function POST(request:NextRequest){
 try{
  const admin=await authenticate(request);
  if(!admin)return NextResponse.json({ok:false,error:"AUTH_REQUIRED"},{status:401});
  const length=Number(request.headers.get("content-length")||0);
  if(length>256000)return NextResponse.json({ok:false,error:"PAYLOAD_TOO_LARGE"},{status:413});
  const body=await request.json() as Raw,action=cleanString(body.action,40),id=cleanString(body.id,100),data=(body.data&&typeof body.data==="object"?body.data:{}) as Raw;
  const products=adminDb.collection(CATALOG_PRODUCTS_COLLECTION),categories=adminDb.collection(CATALOG_CATEGORIES_COLLECTION),addons=adminDb.collection(CATALOG_ADDONS_COLLECTION);
  if(action==="saveProduct"||action==="toggleProduct"){if(!id||!validId(id))throw new Error("ID_REQUIRED");
    const ref=products.doc(id),payload=product(data);
    const retire=action==="saveProduct"&&process.env.DFL_MEDIA_RETIREMENT_ENABLED==="true";
    await adminDb.runTransaction(async tx=>{
      const previous=await tx.get(ref),before=previous.data();
      // Miniatura não declarada: vale só enquanto a foto principal for a mesma (nunca mostrar miniatura de foto antiga).
      if(action==="saveProduct"&&before){
        const was=JSON.stringify(Array.isArray(before.detailsItems)?before.detailsItems:[]),now=JSON.stringify((payload as Raw).detailsItems??[]);
        // A lista mudou: a confirmação de "lista completa" era da lista anterior e precisa ser refeita.
        if(was!==now&&!("ingredientsComplete" in payload))(payload as Raw).ingredientsComplete=FieldValue.delete();
        const next=(payload as Raw).removableIngredients;
        if(Array.isArray(next)&&next.length&&!("noRemovalsAllowed" in payload))(payload as Raw).noRemovalsAllowed=FieldValue.delete();
      }
      if(action==="saveProduct"&&!("thumbImage" in payload)&&before?.thumbImage&&before.image!==payload.image)(payload as Raw).thumbImage=FieldValue.delete();
      tx.set(ref,payload,{merge:true});
      tx.delete(catalogSnapshot());
      if(retire){
        const keptThumb="thumbImage" in payload?thumbOf(payload.thumbImage):before?.thumbImage;
        queueMediaRetirement(adminDb,tx,productRetirement(id,before?.image,payload.image,before?.thumbImage,keptThumb));
      }
    });
  }
  else if(action==="setThumbImage"){
    // Preenchimento retroativo: toca SOMENTE em thumbImage, e so se a foto principal continua a esperada e ainda nao ha miniatura.
    if(!id||!validId(id))throw new Error("ID_REQUIRED");
    const thumb=validThumbImage(data.thumbImage),expected=cleanString(data.image,500);
    if(!thumb||!expected)throw new Error("THUMB_INVALID");
    const ref=products.doc(id);
    await adminDb.runTransaction(async tx=>{
      const snapshot=await tx.get(ref);
      if(!snapshot.exists)throw new Error("PRODUCT_NOT_FOUND");
      const current=snapshot.data() as Raw;
      // O painel conhece a foto ja otimizada (/img/x.png vira /img/x.webp); aceita as duas formas da MESMA foto.
      const storedImage=String(current.image??"");
      if((storedImage!==expected&&optimizeLegacyCatalogImage(storedImage)!==expected)||current.thumbImage)throw new Error("THUMB_STALE");
      tx.update(ref,{thumbImage:thumb,updatedAt:FieldValue.serverTimestamp()});
      tx.delete(catalogSnapshot());
    });
  }
  else if(action==="bulkAvailability"){
    const enabled=body.enabled;
    const rawItems=Array.isArray(body.items)?body.items as Array<Raw>:[];
    if(typeof enabled!=="boolean"||!rawItems.length||rawItems.length>40)throw new Error("BULK_AVAILABILITY_INVALID");
    const items=rawItems.map(item=>({id:cleanString(item.id,100),expected:item.expected}));
    if(items.some(item=>!validId(item.id)||typeof item.expected!=="boolean"||item.expected===enabled)||new Set(items.map(item=>item.id)).size!==items.length)throw new Error("BULK_AVAILABILITY_INVALID");
    // Todos os documentos precisam existir. Não criar documentos parciais do catálogo.
    await adminDb.runTransaction(async tx => {
      const refs=items.map(item=>products.doc(item.id));
      const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));
      snapshots.forEach((snapshot,index)=>{
        if(!snapshot.exists)throw new Error("PRODUCT_NOT_FOUND");
        const data=snapshot.data() as Raw;
        const current=typeof data.disponivel==="boolean"?data.disponivel:typeof data.available==="boolean"?data.available:true;
        if(current!==items[index].expected)throw new Error("BULK_AVAILABILITY_STALE");
      });
      refs.forEach(ref=>tx.update(ref,{disponivel:enabled,updatedAt:FieldValue.serverTimestamp()}));
      tx.delete(catalogSnapshot());
    });
   }
   else if(action==="saveCategory"||action==="toggleCategory"){if(!id||!validId(id))throw new Error("ID_REQUIRED");const label=cleanString(data.label,100);if(!label)throw new Error("CATEGORY_INVALID");const batch=adminDb.batch();batch.set(categories.doc(id),{...data,id,label,updatedAt:FieldValue.serverTimestamp()},{merge:true});batch.delete(catalogSnapshot());await batch.commit();}
  else if(action==="deleteCategory"){if(!id||!validId(id))throw new Error("ID_REQUIRED");const used=await products.where("category","==",id).limit(1).get();if(!used.empty)throw new Error("CATEGORY_IN_USE");const batch=adminDb.batch();batch.delete(categories.doc(id));batch.delete(catalogSnapshot());await batch.commit();}
  else if(action==="saveAddon"||action==="toggleAddon"){if(!id||!validId(id))throw new Error("ID_REQUIRED");const batch=adminDb.batch();batch.set(addons.doc(id),{...addon(data),id},{merge:true});batch.delete(catalogSnapshot());await batch.commit();}
  else if(action==="reorderCategories"||action==="reorderProducts"){
   const items=Array.isArray(body.items)?body.items as Array<Raw>:[]; if(!items.length||items.length>200)throw new Error("ORDER_INVALID");
   const col=action==="reorderCategories"?categories:products,batch=adminDb.batch();
   items.forEach(item=>{const itemId=cleanString(item.id,100),sortOrder=finite(item.sortOrder);if(!itemId||!validId(itemId)||sortOrder==null)throw new Error("ORDER_INVALID");batch.set(col.doc(itemId),{sortOrder,updatedAt:FieldValue.serverTimestamp()},{merge:true});});
   batch.delete(catalogSnapshot());
   await batch.commit();
  }
  else if(action==="standardizeProducts"){
   const items=Array.isArray(body.items)?body.items as Array<Raw>:[]; if(!items.length||items.length>200)throw new Error("ORDER_INVALID");
   const ids=items.map(item=>cleanString(item.id,100));
   if(ids.some(itemId=>!itemId||!validId(itemId))||new Set(ids).size!==ids.length)throw new Error("ID_REQUIRED");
   const refs=ids.map(itemId=>products.doc(itemId));
   const current=await adminDb.getAll(...refs);
   if(current.some(snapshot=>!snapshot.exists))throw new Error("PRODUCT_NOT_FOUND");
   const backupRef=adminDb.collection(BACKUP_COLLECTION).doc();
   const batch=adminDb.batch();
   batch.set(backupRef,{action:"standardizeProducts",createdAt:FieldValue.serverTimestamp(),count:items.length,adminEmail:cleanString(admin.email,200)});
   current.forEach(snapshot=>batch.set(backupRef.collection("products").doc(snapshot.id),snapshot.data() as Raw));
   items.forEach((item,index)=>{
    const itemData=(item.data&&typeof item.data==="object"?item.data:{}) as Raw;
    batch.set(refs[index],product(itemData),{merge:true});
   });
   batch.delete(catalogSnapshot());
   await batch.commit();
   // Marca de cada produto logo após gravar: a restauração só mexe no que continua exatamente como esta padronização deixou.
   const written=await adminDb.getAll(...refs);
   const marks=adminDb.batch();
   written.forEach(snapshot=>marks.set(backupRef.collection("applied").doc(snapshot.id),{updatedAt:snapshot.data()?.updatedAt??null}));
   await marks.commit();
   await invalidate();
   return NextResponse.json({ok:true,backupId:backupRef.id},{headers:{"Cache-Control":"no-store"}});
  }
  else if(action==="setProductRemovals"){
   // Lote de retiradas: só o campo removableIngredients, somado ao que já existe no momento da gravação (edições simultâneas não se perdem).
   const items=Array.isArray(body.items)?body.items as Array<Raw>:[]; if(!items.length||items.length>200)throw new Error("ORDER_INVALID");
   const wanted=items.map(item=>({id:cleanString(item.id,100),add:Array.isArray(item.add)?item.add as unknown[]:[]}));
   if(wanted.some(item=>!validId(item.id)||!item.add.length)||new Set(wanted.map(item=>item.id)).size!==wanted.length)throw new Error("ID_REQUIRED");
   const backupRef=adminDb.collection(BACKUP_COLLECTION).doc();
   const changed=await adminDb.runTransaction(async tx=>{
    const refs=wanted.map(item=>products.doc(item.id));
    const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
    const plan=snaps.map((snapshot,index)=>{
     if(!snapshot.exists)throw new Error("PRODUCT_NOT_FOUND");
     const current=snapshot.data() as Raw,details=Array.isArray(current.detailsItems)?current.detailsItems as string[]:[];
     const before=Array.isArray(current.removableIngredients)?current.removableIngredients as Array<{id:string;label:string}>:[];
     const byId=new Map(before.map(entry=>[entry.id,entry]));
     for(const entry of wanted[index].add){const e=entry as Raw;if(typeof e.id==="string"&&typeof e.label==="string"&&!byId.has(e.id))byId.set(e.id,{id:e.id,label:e.label});}
     const after=parseCatalogRemovableIngredients([...byId.values()],details,String(current.category??""),current.bundleItems??[]);
     return {ref:refs[index],id:wanted[index].id,before,after};
    }).filter(entry=>entry.after.length!==entry.before.length);
    plan.forEach(entry=>{
     tx.update(entry.ref,{removableIngredients:entry.after,noRemovalsAllowed:FieldValue.delete(),updatedAt:FieldValue.serverTimestamp()});
     tx.set(backupRef.collection("products").doc(entry.id),{before:entry.before,after:entry.after});
    });
    if(plan.length)tx.set(backupRef,{action:"setProductRemovals",createdAt:FieldValue.serverTimestamp(),count:plan.length,adminEmail:cleanString(admin.email,200)});
    return plan.length;
   });
   await invalidate();
   return NextResponse.json({ok:true,backupId:changed?backupRef.id:"",changedCount:changed},{headers:{"Cache-Control":"no-store"}});
  }
  else if(action==="setProductComposition"){
   // Declarações explícitas do dono por produto: toca só nesses dois campos.
   const items=Array.isArray(body.items)?body.items as Array<Raw>:[]; if(!items.length||items.length>200)throw new Error("ORDER_INVALID");
   const wanted=items.map(item=>({id:cleanString(item.id,100),complete:typeof item.ingredientsComplete==="boolean"?item.ingredientsComplete:undefined,none:typeof item.noRemovalsAllowed==="boolean"?item.noRemovalsAllowed:undefined}));
   if(wanted.some(item=>!validId(item.id)||(item.complete===undefined&&item.none===undefined))||new Set(wanted.map(item=>item.id)).size!==wanted.length)throw new Error("ID_REQUIRED");
   await adminDb.runTransaction(async tx=>{
    const refs=wanted.map(item=>products.doc(item.id));
    const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
    snaps.forEach((snapshot,index)=>{
     if(!snapshot.exists)throw new Error("PRODUCT_NOT_FOUND");
     const current=snapshot.data() as Raw,want=wanted[index];
     const listed=Array.isArray(current.detailsItems)&&current.detailsItems.length>0;
     const eligible=current.category!=="bebidas"&&!(Array.isArray(current.bundleItems)&&current.bundleItems.length);
     const removable=Array.isArray(current.removableIngredients)?current.removableIngredients.length:0;
     if((want.complete===true||want.none===true)&&(!listed||!eligible))throw new Error("COMPOSITION_INVALID");
     if(want.none===true&&removable>0)throw new Error("COMPOSITION_INVALID");
     const patch:Raw={updatedAt:FieldValue.serverTimestamp()};
     if(want.complete!==undefined)patch.ingredientsComplete=want.complete?true:FieldValue.delete();
     if(want.none!==undefined)patch.noRemovalsAllowed=want.none?true:FieldValue.delete();
     tx.update(refs[index],patch);
    });
   });
  }
  else if(action==="restoreCatalogBackup"){
   const backupId=cleanString(body.backupId,100); if(!backupId||!validId(backupId))throw new Error("BACKUP_ID_REQUIRED");
   const backupRef=adminDb.collection(BACKUP_COLLECTION).doc(backupId);
   const meta=await backupRef.get(),kind=meta.data()?.action;
   if(!meta.exists||(kind!=="standardizeProducts"&&kind!=="setProductRemovals"))throw new Error("BACKUP_NOT_FOUND");
   const saved=await backupRef.collection("products").get();
   if(saved.empty||saved.size>200)throw new Error("BACKUP_INVALID");
   let restored=0,kept=0;
   if(kind==="setProductRemovals"){
    // Só devolve a retirada de quem ainda está como o lote deixou; quem foi editado depois fica como está.
    await adminDb.runTransaction(async tx=>{
     restored=0;kept=0;
     const refs=saved.docs.map(snapshot=>products.doc(snapshot.id));
     const current=await Promise.all(refs.map(ref=>tx.get(ref)));
     current.forEach((snapshot,index)=>{
      const plan=saved.docs[index].data() as {before:Array<{id:string}>;after:Array<{id:string}>};
      const now=snapshot.exists&&Array.isArray(snapshot.data()?.removableIngredients)?(snapshot.data()!.removableIngredients as Array<{id:string}>).map(e=>e.id).sort().join("|"):"";
      if(!snapshot.exists||now!==plan.after.map(e=>e.id).sort().join("|")){kept+=1;return;}
      tx.update(refs[index],{removableIngredients:plan.before.length?plan.before:FieldValue.delete(),updatedAt:FieldValue.serverTimestamp()});
      restored+=1;
     });
     if(restored)tx.delete(catalogSnapshot());
    });
   }else{
    const applied=await backupRef.collection("applied").get();
    // Backup antigo, sem as marcas de gravação, não permite provar o que mudou depois: não restaura às cegas.
    if(applied.empty)throw new Error("BACKUP_LEGACY");
    const marks=new Map(applied.docs.map(snapshot=>[snapshot.id,snapshot.data().updatedAt]));
    await adminDb.runTransaction(async tx=>{
     restored=0;kept=0;
     const refs=saved.docs.map(snapshot=>products.doc(snapshot.id));
     const current=await Promise.all(refs.map(ref=>tx.get(ref)));
     current.forEach((snapshot,index)=>{
      const mark=marks.get(saved.docs[index].id),at=snapshot.data()?.updatedAt;
      const same=snapshot.exists&&mark&&at&&typeof mark.isEqual==="function"?mark.isEqual(at):false;
      if(!same){kept+=1;return;}
      tx.set(refs[index],saved.docs[index].data(),{merge:false});
      restored+=1;
     });
     if(restored)tx.delete(catalogSnapshot());
    });
   }
   await backupRef.set({restoredAt:FieldValue.serverTimestamp(),restoredBy:cleanString(admin.email,200),restoredCount:restored,keptCount:kept},{merge:true});
   await invalidate();
   return NextResponse.json({ok:true,restoredCount:restored,keptCount:kept},{headers:{"Cache-Control":"no-store"}});
  } else return NextResponse.json({ok:false,error:"ACTION_INVALID"},{status:400});
  await invalidate();
  return NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
 }catch(error){
  const code=error instanceof Error?error.message:"CATALOG_MUTATION_FAILED";
  const removalError=code.startsWith("REMOVABLE_");
   const client=new Set(["COMPOSITION_INVALID","BACKUP_LEGACY","THUMB_INVALID","THUMB_STALE","BULK_AVAILABILITY_INVALID","BULK_AVAILABILITY_STALE","PRODUCT_INVALID","PROMOTION_INVALID","ADDON_INVALID","CATEGORY_INVALID","CATEGORY_IN_USE","ID_REQUIRED","ORDER_INVALID","PRODUCT_NOT_FOUND","BACKUP_ID_REQUIRED","BACKUP_NOT_FOUND","BACKUP_INVALID"]);
  // Recusa esperada (ex.: miniatura ja gravada) vira aviso; so falha real do servidor vira erro.
  if(client.has(code)||removalError)console.warn("[api/admin/catalog] recusa",code);else console.error("[api/admin/catalog]",error);
  return NextResponse.json({ok:false,error:(client.has(code)||removalError)?code:"CATALOG_MUTATION_FAILED"},{status:(client.has(code)||removalError)?400:500});
 }
}
