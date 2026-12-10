/** Shared scroll ownership across commerce dialogs; release order is irrelevant. */
type LockState={previous:string;tokens:symbol[]};
const states=new WeakMap<Document,LockState>();
export function acquireCommerceScrollLock(doc:Document){
 let state=states.get(doc);
 if(!state){state={previous:doc.body.style.overflow,tokens:[]};states.set(doc,state)}
 const owner=state;
 const token=Symbol("commerce-dialog");owner.tokens.push(token);doc.body.style.overflow="hidden";
 let released=false;
 return {isTop:()=>!released&&owner.tokens[owner.tokens.length-1]===token,release:()=>{
  if(released)return false;released=true;
  owner.tokens=owner.tokens.filter(value=>value!==token);
  if(owner.tokens.length)return false;
  doc.body.style.overflow=owner.previous;states.delete(doc);return true;
 }};
}
