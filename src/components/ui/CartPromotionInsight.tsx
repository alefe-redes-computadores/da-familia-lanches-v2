"use client";
import { useEffect,useMemo,useState } from "react";
import { useCartStore } from "@/store/cart.store";
import { useAuthStore } from "@/store/auth.store";
import { useCustomerOrderStats } from "@/hooks/useCustomerOrderStats";
import { getPublicPromotions,selectPromotionOpportunity,publicPromotionSnapshot,nextPromotionBoundary,type PublicPromotion,type EligibleBase } from "@/lib/publicPromotions";
import styles from "./CartPromotionInsight.module.css";
import { BaoNote } from "./BaoNote";
import {isPromotionalProduct} from "@/lib/couponPolicy";
import {confirmedFirstPurchase} from "@/lib/cartCommercialEvidence";
const money=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function CartPromotionInsight(){
  const total=useCartStore((s)=>s.getCartTotal());
  const user=useAuthStore((s)=>s.currentUser);
  const orderStats=useCustomerOrderStats();
  const[promotions,setPromotions]=useState<PublicPromotion[]>([]);
  const [clock,setClock]=useState(()=>Date.now());
  useEffect(()=>{let active=true,timer:ReturnType<typeof setTimeout>|undefined,loading=false;
    const update=async()=>{if(!active)return;if(timer)clearTimeout(timer);const now=Date.now();setClock(now);let snapshot=publicPromotionSnapshot();
      if(!snapshot){setPromotions([]);if(loading||document.visibilityState==="hidden")return;loading=true;try{await getPublicPromotions();}finally{loading=false;}if(!active)return;snapshot=publicPromotionSnapshot();}
      setPromotions(snapshot?.items??[]);const current=Date.now();setClock(current);if(timer)clearTimeout(timer);
      const boundary=snapshot?nextPromotionBoundary(snapshot.items,snapshot.expiresAt,current):null;
      if(boundary!==null)timer=setTimeout(()=>void update(),Math.min(2147483647,Math.max(1,boundary-current)));
    };
    const resume=()=>{if(document.visibilityState!=="hidden")void update();};void update();document.addEventListener("visibilitychange",resume);window.addEventListener("online",resume);
    return()=>{active=false;if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",resume);window.removeEventListener("online",resume);};
  },[]);
  const items=useCartStore((s)=>s.items);
  // Mesma autoridade do checkout/servidor (couponPolicy): primeira compra e itens promocionais decidem o anúncio.
  const eligiblePromotions=useMemo(()=>promotions.filter((promotion)=>{
    if(promotion.firstPurchaseOnly||promotion.code.toUpperCase()==="BEMVINDO10")return confirmedFirstPurchase(Boolean(user),orderStats);
    return true;
  }),[orderStats.loading,orderStats.error,orderStats.initialized,orderStats.total,promotions,user]);
  const opportunity=useMemo(()=>{
    const eligibleBase:EligibleBase=(coupon)=>{
      if(coupon.stackWithPromotions!==false&&coupon.code.toUpperCase()!=="BEMVINDO10")return total;
      return items.reduce((sum,item)=>{const addons=(item.selectedAddons||[]).reduce((n,a)=>n+(Number(a.price)||0),0);
        return isPromotionalProduct({price:item.price-addons,oldPrice:item.oldPrice,category:String(item.category??"")},Boolean(item.upsellSourceId))?sum:sum+item.price*item.quantity;},0);
    };
    return selectPromotionOpportunity(eligiblePromotions,total,clock,eligibleBase);
  },[eligiblePromotions,total,clock,items]);
  const [explain,setExplain]=useState(false);
  // Só explica quando há item em promoção na sacola e um cupom publicado que não soma com promoção.
  const blocked=useMemo(()=>{
    const promotionalItem=items.find((item)=>{const addons=(item.selectedAddons||[]).reduce((n,a)=>n+(Number(a.price)||0),0);
      return isPromotionalProduct({price:item.price-addons,oldPrice:item.oldPrice,category:String(item.category??"")},Boolean(item.upsellSourceId));});
    const coupon=eligiblePromotions.find((promotion)=>promotion.stackWithPromotions===false||promotion.code.toUpperCase()==="BEMVINDO10");
    return promotionalItem&&coupon?{item:promotionalItem.name,code:coupon.code}:null;
  },[items,eligiblePromotions]);
  if(opportunity)return <div className={styles.card}><BaoNote tone="light" headline={opportunity.kind==="near"?`Faltam ${money(opportunity.missing)} para ${opportunity.coupon.code}`:`${opportunity.coupon.code} disponível`}>{opportunity.kind==="near"?(opportunity.coupon.description||"Complete o pedido mínimo e confira o código na próxima etapa."):`${opportunity.coupon.description||"Cupom promocional disponível."} Confira na próxima etapa antes de finalizar.`}</BaoNote></div>;
  if(!blocked)return null;
  return <div className={styles.card}><BaoNote tone="light" action={explain?undefined:{label:"Entender descontos",onClick:()=>setExplain(true)}}>{blocked.item} já está com desconto. O cupom {blocked.code} não soma com essa promoção.{explain&&" Se houver outros itens sem promoção na sacola, o cupom vale só sobre eles. O valor final é conferido na próxima etapa."}</BaoNote></div>;
}
