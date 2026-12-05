"use client";
import { useState } from "react";
import {Bell} from "lucide-react";
export function CustomerPushPreference(){const [message,setMessage]=useState("");return <div><button type="button" onClick={()=>setMessage("Os avisos no celular estão em preparação. Acompanhe o pedido nesta tela; nenhuma permissão foi solicitada.")}><Bell size={16}/> Avisos no celular · em breve</button>{message&&<small role="status">{message}</small>}</div>;}
