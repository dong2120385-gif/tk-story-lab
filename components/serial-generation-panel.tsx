'use client';
import {useEffect,useState} from 'react';
type Run={id:string;episodeId:string;status:string;scope:string;submissions:number;maxSubmissions:number;shots:{shotId:string;label:string;phase:string;error?:string;recordId?:string;quality?:{metrics?:unknown}}[]};
const labels:Record<string,string>={ready:'等待开始',preparing:'核对提示词与素材',prepared:'等待真实尾帧',submitting:'正在提交（禁止重复）',waiting:'等待 #91 回传',quality:'逐帧技术质检',review:'等待内容验片',blocked:'已阻断，需检查',passed:'质检通过',running:'运行中',paused:'已暂停',completed:'已完成'};
export default function SerialPanel({initialEpisode}:{initialEpisode:string}){
 const [episode,setEpisode]=useState(initialEpisode),[runs,setRuns]=useState<Run[]>([]),[ready,setReady]=useState(false),[start,setStart]=useState(1),[end,setEnd]=useState(1),[limit,setLimit]=useState(1),[scope,setScope]=useState('strict'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function refresh(){const r=await fetch('/api/runninghub/serial-generation'+(episode?'?episodeId='+encodeURIComponent(episode):''),{cache:'no-store'}),v=await r.json() as {error?:string;runs:Run[];worker:{ready:boolean}};if(!r.ok)throw Error(v.error);setRuns(v.runs);setReady(v.worker.ready)}
 useEffect(()=>{let alive=true;const tick=()=>refresh().catch(e=>{if(alive)setError(e.message)});void tick();const timer=setInterval(tick,10000);return()=>{alive=false;clearInterval(timer)}},[episode]);
 async function act(body:Record<string,unknown>){setBusy(true);setError('');try{const r=await fetch('/api/runninghub/serial-generation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),v=await r.json() as {error?:string};if(!r.ok)throw Error(v.error);await refresh()}catch(e){setError(e instanceof Error?e.message:'操作失败')}finally{setBusy(false)}}
 return <main style={{maxWidth:1000,margin:'40px auto',padding:24,color:'#eee',background:'#17191c',borderRadius:16}}>
 <a href="/rh-native/zh-cn/ai-comic/projects">← 返回 TK 项目</a><h1>自动逐镜生成</h1>
 <p>国内 Plus · H3G1 · 原保存工作流。上一镜收到 #91 且通过选定质检，才处理下一镜。已有选中成片先验片沿用，结果不明不会重提。</p>
 <p>后台解码接收器：<strong style={{color:ready?'#c8ff00':'#ffb86c'}}>{ready?'在线':'离线，队列会等待恢复'}</strong>。关闭网页可继续；本机接收器所在电脑需保持开机联网。</p>
 <section style={{display:'grid',gap:14,margin:'24px 0'}}>
 <label>剧集 ID <input aria-label="剧集 ID" value={episode} onChange={e=>setEpisode(e.target.value.trim())}/></label>
 <label>从第 <input aria-label="起始镜头" type="number" min={1} value={start} onChange={e=>setStart(Number(e.target.value))}/> 镜，到第 <input aria-label="结束镜头" type="number" min={start} value={end} onChange={e=>{setEnd(Number(e.target.value));setLimit(Math.max(1,Number(e.target.value)-start+1))}}/> 镜（分集中的顺序）</label>
 <label>本次最多提交 <input aria-label="提交上限" type="number" min={1} value={limit} onChange={e=>setLimit(Number(e.target.value))}/> 次，不自动重试失败镜头</label>
 <label>质检规则 <select aria-label="质检规则" value={scope} onChange={e=>setScope(e.target.value)}><option value="strict">技术检查 + 每镜人工内容确认</option><option value="technical">自动技术质检通过后继续</option></select></label>
 <p>{scope==='strict'?'自动检查文件和画面指标后，等待你或验片人员确认剧情、台词、人物与音色，再继续。':'自动模式仅检查解码、尺寸时长、黑帧、参考图近似匹配和首帧衔接。它不能可靠判断剧情、身份、动作和音色是否正确，不代表内容验片合格。'}</p>
 <button disabled={busy||!episode||!ready} onClick={()=>act({action:'create',episodeId:episode,start,end,maxSubmissions:limit,scope})}>启动逐镜队列</button>
 </section>
 {error&&<p role="alert" style={{color:'#ff9d9d'}}>{error}</p>}
 {runs.map(run=><section key={run.id} style={{borderTop:'1px solid #444',paddingTop:20}}><h2>{labels[run.status]||run.status} · 已提交 {run.submissions}/{run.maxSubmissions}</h2><p>质检：{run.scope==='strict'?'技术 + 内容确认':'自动技术检查（不含语义验片）'}</p>
 <button disabled={busy||run.status==='completed'} onClick={()=>act({action:run.status==='running'?'pause':'resume',episodeId:run.episodeId,runId:run.id})}>{run.status==='running'?'暂停后续提交':'继续原队列'}</button><p>暂停不取消已提交的上游任务，接收器继续保存回传。</p>
 <table style={{width:'100%',textAlign:'left'}}><thead><tr><th>镜头</th><th>状态</th><th>检查结果</th></tr></thead><tbody>{run.shots.map(s=><tr key={s.shotId}><td>{s.label}</td><td>{labels[s.phase]||s.phase}</td><td>{s.error||'—'}{s.recordId&&<a style={{marginLeft:12}} target="_blank" rel="noreferrer" href={'/api/runninghub/native-workflow?video='+encodeURIComponent(s.recordId)}>查看原片</a>}{s.phase==='review'&&<button disabled={busy} onClick={()=>act({action:'approve',episodeId:run.episodeId,runId:run.id,recordId:s.recordId})}>已验片，内容正确，继续</button>}</td></tr>)}</tbody></table>
 </section>)}
 <style>{`input,select,button{background:#25282c;color:#eee;border:1px solid #60656d;border-radius:6px;padding:8px}input[type=number]{width:80px}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}a{color:#d1ee70}td,th{padding:12px 4px}`}</style>
 </main>;
}
