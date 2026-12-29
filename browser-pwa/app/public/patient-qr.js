// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
// Offline identifier only. No patient details, URLs, or executable input.
const UUID=/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const ALPHABET='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
export function parseCode(str){
 if(typeof str!=='string'||str.length>64)return '';
 const raw=str.trim().replace(/^WN1:/i,'').toLowerCase();
 const id=raw.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
 return UUID.test(id)?id:'';
}

// Fixed QR version 2, M error correction, 36 alphanumeric characters,
// one block of 28 data and 16 Reed-Solomon error-correction codewords.
function multiply(a,b){
 let value=0;
 for(;b;b>>=1){if(b&1)value^=a;a=(a<<1)^((a&128)?0x11d:0);}
 return value;
}
function codewords(text){
 let bits='';
 const append=(n,width)=>{bits+=n.toString(2).padStart(width,'0');};
 append(2,4);append(text.length,9);
 for(let i=0;i<text.length;i+=2)append(ALPHABET.indexOf(text[i])*45+ALPHABET.indexOf(text[i+1]),11);
 append(0,5);append(0xec,8);
 const data=bits.match(/.{8}/g).map(s=>parseInt(s,2));
 let generator=[1],root=1;
 for(let i=0;i<16;i++){
  const next=[...generator,0];
  generator.forEach((v,j)=>{next[j+1]^=multiply(v,root);});generator=next;root=multiply(root,2);
 }
 const remainder=Array(16).fill(0);
 for(const byte of data){
  const lead=byte^remainder.shift();remainder.push(0);
  for(let i=0;i<16;i++)remainder[i]^=multiply(lead,generator[i+1]);
 }
 for(const byte of remainder)append(byte,8);
 return bits+'0000000';
}
function matrix(text){
 const m=Array.from({length:25},()=>Array(25).fill(null));
 function target(cx,cy,radius){
  for(let y=0;y<25;y++)for(let x=0;x<25;x++){
   const r=Math.max(Math.abs(cx-x),Math.abs(cy-y));
   if(r<=radius)m[y][x]=radius===2?r!==1:r!==2&&r!==4;
  }
 }
 target(3,3,4);target(21,3,4);target(3,21,4);target(18,18,2);
 for(let i=8;i<=16;i++)m[6][i]=m[i][6]=i%2===0;
 // Both format copies specify M and mask 0. Reserve them before data placement.
 for(let i=0;i<15;i++){
  const bit=!!(0x5412&(1<<i));
  m[i<6?i:i<8?i+1:i+10][8]=bit;
  m[8][i<8?24-i:i===8?7:14-i]=bit;
 }
 m[17][8]=true;
 const bits=codewords(text);let index=0,up=true;
 for(let right=24;right>=1;right-=2){
  if(right===6)right--;
  for(let k=0;k<25;k++){
   const y=up?24-k:k;
   for(const x of [right,right-1])if(m[y][x]===null)m[y][x]=(bits[index++]==='1')!==((x+y)%2===0);
  }
  up=!up;
 }
 return m;
}
export function qrSvg(uuid){
 if(typeof uuid!=='string'||!UUID.test(uuid))return '';
 const m=matrix('WN1:'+uuid.replaceAll('-','').toUpperCase());
 let path='';
 m.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)path+='M'+(x+4)+' '+(y+4)+'h1v1h-1z';}));
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 33 33" width="198" height="198" shape-rendering="crispEdges" aria-hidden="true"><rect width="33" height="33" fill="white"/><path fill="black" d="'+path+'"/></svg>';
}
