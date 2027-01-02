"use client";
import { useEffect,useState } from "react";
import type { User } from "firebase/auth";
import { loadFirestore } from "@/lib/firestoreClient";
import { normalizeProfile,type UserProfile } from "@/lib/userProfile";
/** confirmed = o servidor respondeu. Sem isso, "nenhum endereço" é desconhecimento, e gravar a lista apagaria os salvos. */
type Owned={uid:string;profile:UserProfile|null;loading:boolean;confirmed:boolean};
export function useUserProfile(user:User|null){
 const uid=user?.uid??"";
 const [owned,setOwned]=useState<Owned>(()=>({uid,profile:null,loading:Boolean(uid),confirmed:false}));
 useEffect(()=>{
  if(!uid){setOwned({uid:"",profile:null,loading:false,confirmed:false});return;}
  let alive=true;
  setOwned({uid,profile:null,loading:true,confirmed:false});
  let stop=()=>{};
  const failed=(error:unknown)=>{
   console.warn("[profile] Não foi possível carregar o perfil.",error);
   if(alive)setOwned({uid,profile:null,loading:false,confirmed:false});
  };
  loadFirestore().then(({fs,db})=>{
   if(!alive)return;
   stop=fs.onSnapshot(fs.doc(db,"Usuarios",uid),{includeMetadataChanges:true},snapshot=>{
    if(alive)setOwned({uid,profile:snapshot.exists()?normalizeProfile(snapshot.data()):null,loading:false,confirmed:!snapshot.metadata.fromCache});
   },failed);
  },failed);
  return()=>{alive=false;stop()};
 },[uid]);
 if(owned.uid!==uid)return{profile:null,loading:Boolean(uid),confirmed:false};
 return{profile:owned.profile,loading:owned.loading,confirmed:owned.confirmed};
}
