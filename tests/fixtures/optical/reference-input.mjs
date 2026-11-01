// Deterministic synthetic geometry; no document text or customer data.
export function opticalReferenceRows(seed){
 let state=seed>>>0;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const count=3+seed%12,spaces=2+seed%8,pageLines=5+seed%6;
 return Array.from({length:count},(_,line)=>{const items=[],last=line===count-1;for(let word=0;word<=spaces;word++){
  const chars=3+Math.floor(random()*8);for(let c=0;c<chars;c++){const width=.42+random()*.04;items.push({text:'a',space:false,q:Math.round(width*16384),natural:width,inkLeft:random()*.15,inkRight:width-random()*.15});}
  if(word<spaces){const natural=.8+(seed%3)*.1;items.push({text:' ',space:true,mutable:!last,q:Math.round((natural+(last?0:.35))*16384),natural});}
 }return {line,page:Math.floor(line/pageLines),x:25+(seed%4)*.2,y:30+(line%pageLines)*5,em:4.2,last,items};});
}
