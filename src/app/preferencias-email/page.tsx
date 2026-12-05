import type {Metadata} from "next";
import {UnsubscribeEmail} from "@/components/home/UnsubscribeEmail";
export const metadata:Metadata={title:"Preferências de e-mail",robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function Page({searchParams}:{searchParams:Promise<{token?:string}>}){const {token}=await searchParams;return <UnsubscribeEmail token={typeof token==="string"?token.slice(0,1000):""}/>;}
