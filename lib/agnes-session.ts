/** Upgrade the existing HttpOnly Pavo session to all TK image entry points. */
let restoring:Promise<void>|undefined;
export function ensureAgnesSession(){
 if(!restoring)restoring=fetch('/api/pavo',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'image-session'}),cache:'no-store'}).then(async response=>{if(!response.ok){const result=await response.json();throw Error(result.error||'请先到 Pavo 生图页连接账号')}}).catch(error=>{restoring=undefined;throw error});
 return restoring;
}
