"use client";
import { useEffect,useState } from "react";
import { doc,onSnapshot } from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "@/lib/firebase";
import { normalizeProfile,type UserProfile } from "@/lib/userProfile";
type Owned={uid:string;profile:UserProfile|null;loading:boolean};
export function useUserProfile(user:User|null){
 const uid=user?.uid??"";
 const [owned,setOwned]=useState<Owned>(()=>({uid,profile:null,loading:Boolean(uid)}));
 useEffect(()=>{
  if(!uid){setOwned({uid:"",profile:null,loading:false});return;}
  let alive=true;
  setOwned({uid,profile:null,loading:true});
  const stop=onSnapshot(doc(db,"Usuarios",uid),snapshot=>{
   if(alive)setOwned({uid,profile:snapshot.exists()?normalizeProfile(snapshot.data()):null,loading:false});
  },error=>{
   console.warn("[profile] Não foi possível carregar o perfil.",error);
   if(alive)setOwned({uid,profile:null,loading:false});
  });
  return()=>{alive=false;stop()};
 },[uid]);
 if(owned.uid!==uid)return{profile:null,loading:Boolean(uid)};
 return{profile:owned.profile,loading:owned.loading};
}
