'use client';

import {useState} from 'react';

export default function StorySessionConnect(){
 const [token,setToken]=useState(''),[refreshToken,setRefreshToken]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function connect(){
  if(!token.trim()){setMessage('请先粘贴 Rh-Accesstoken');return}
  setBusy(true);setMessage('正在验证并加密保存…');
  try{
   const response=await fetch('/api/runninghub/story-session',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:token.trim(),refreshToken:refreshToken.trim()})});
   const result=await response.json() as {connected?:boolean;userId?:string;error?:string};
   if(!response.ok||!result.connected)throw Error(result.error||'绑定失败');
   setToken('');setRefreshToken('');setMessage(`绑定成功：RunningHub ${result.userId}`);
  }catch(error){setMessage(error instanceof Error?error.message:'绑定失败')}
  finally{setBusy(false)}
 }
 return <section style={{marginTop:28,padding:20,border:'1px solid #3c4143',borderRadius:12,background:'#17191a'}}>
  <h2 style={{marginTop:0}}>绑定 RunningHub 创作账号</h2>
  <p style={{color:'#bbb',lineHeight:1.7}}>在已登录的 RunningHub 页面按 F12，打开“应用/Application → 本地存储/Local Storage”，复制 <code>Rh-Accesstoken</code> 和 <code>Rh-Refreshtoken</code>。令牌只会发送到你的 TK 站点并加密保存，不会显示在聊天中。</p>
  <label style={{display:'block',margin:'14px 0 6px'}}>Rh-Accesstoken</label>
  <textarea value={token} onChange={event=>setToken(event.target.value)} spellCheck={false} autoComplete="off" style={{width:'100%',minHeight:74,boxSizing:'border-box',padding:10,background:'#0d0f10',color:'#eee',border:'1px solid #4d5355',borderRadius:8}} />
  <label style={{display:'block',margin:'14px 0 6px'}}>Rh-Refreshtoken（用于自动续期）</label>
  <textarea value={refreshToken} onChange={event=>setRefreshToken(event.target.value)} spellCheck={false} autoComplete="off" style={{width:'100%',minHeight:74,boxSizing:'border-box',padding:10,background:'#0d0f10',color:'#eee',border:'1px solid #4d5355',borderRadius:8}} />
  <button onClick={connect} disabled={busy} style={{marginTop:14,padding:'10px 18px',border:0,borderRadius:8,background:'#c7f23a',color:'#111',fontWeight:700,cursor:busy?'default':'pointer'}}>{busy?'正在绑定…':'验证并绑定'}</button>
  {message&&<p role="status" style={{color:message.startsWith('绑定成功')?'#9cec72':'#ffd36a'}}>{message}</p>}
 </section>
}
