export const OWNER_DEVICE_COOKIE='tk_owner_session';
const SESSION_SECONDS=180*24*60*60;

function secret(){
 const value=process.env.TK_WORKFLOW_RECEIVER_TOKEN;
 if(!value)throw new Error('OWNER_DEVICE_SECRET_UNAVAILABLE');
 return value;
}

function encode(bytes:Uint8Array){
 let value='';for(const byte of bytes)value+=String.fromCharCode(byte);
 return btoa(value).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

function decode(value:string){
 const normalized=value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=');
 return Uint8Array.from(atob(normalized),character=>character.charCodeAt(0));
}

async function signingKey(){
 return crypto.subtle.importKey('raw',new TextEncoder().encode('tk-owner-device-v1:'+secret()),{name:'HMAC',hash:'SHA-256'},false,['sign']);
}

async function signature(payload:string){
 return encode(new Uint8Array(await crypto.subtle.sign('HMAC',await signingKey(),new TextEncoder().encode(payload))));
}

export async function issueOwnerDeviceSession(userId:string){
 const payload=encode(new TextEncoder().encode(JSON.stringify({v:1,userId,expiresAt:Date.now()+SESSION_SECONDS*1000})));
 return payload+'.'+await signature(payload);
}

export async function verifyOwnerDeviceSession(value:string|undefined,expectedUserId:string|undefined){
 try{
  if(!value||!expectedUserId)return false;
  const [payload,provided,...extra]=value.split('.');if(!payload||!provided||extra.length)return false;
  const expected=await signature(payload),left=new TextEncoder().encode(provided),right=new TextEncoder().encode(expected);
  if(left.length!==right.length)return false;let difference=0;for(let index=0;index<left.length;index++)difference|=left[index]^right[index];if(difference)return false;
  const data=JSON.parse(new TextDecoder().decode(decode(payload)));
  return data?.v===1&&data.userId===expectedUserId&&Number(data.expiresAt)>Date.now();
 }catch{return false}
}

export function ownerDeviceCookie(value:string){
 return `${OWNER_DEVICE_COOKIE}=${value}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}
