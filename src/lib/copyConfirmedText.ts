/** Report success only when the platform confirms copying. A rejected clipboard
 * operation can fall back to the legacy browser API, which also returns a verdict. */
export async function copyConfirmedText(value:string):Promise<boolean>{
  if(!value)return false;
  try{
    if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return true;}
  }catch{/* try the browser fallback */}
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const selection=document.getSelection();
  const ranges=selection?Array.from({length:selection.rangeCount},(_,i)=>selection.getRangeAt(i).cloneRange()):[];
  const input=document.createElement("textarea");
  input.value=value;input.readOnly=true;
  Object.assign(input.style,{position:"fixed",opacity:"0",pointerEvents:"none",inset:"0 auto auto 0"});
  const host=previous?.closest('[role="dialog"],[role="alertdialog"]')??document.body;
  try{
    host.appendChild(input);input.focus({preventScroll:true});input.select();
    return document.execCommand("copy")===true;
  }catch{return false;}finally{
    input.remove();
    if(previous?.isConnected)previous.focus({preventScroll:true});
    if(selection){selection.removeAllRanges();for(const range of ranges)try{selection.addRange(range);}catch{/* detached selection */}}
  }
}
