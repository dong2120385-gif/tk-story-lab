/** Pure queue policy. No network calls and no workflow graph construction.
 * A durable runner must atomically persist reserve-submit before calling upstream.
 * An expired lease never constitutes evidence that a submission did not happen.
 */
export type Phase='ready'|'submitting'|'waiting'|'review'|'passed'|'blocked';
export type ShotState={shotId:string;phase:Phase;attempt:number;attemptId?:string;taskId?:string;reason?:string;acceptedHash?:string};
export type Preflight={prompt:string;references:string[];warnings:string[];workflowId:string;mode:string;previousRequired:boolean;previousTaskId?:string;tail?:{sourceTaskId:string;videoHash:string;acceptedVideoHash:string;frameCount:number;frameIndex:number;firstReference:string};bindingsComplete:boolean};
export type Quality={taskId:string;videoHash:string;nodeId:string;decodable:boolean;width:number;height:number;expectedWidth:number;expectedHeight:number;duration:number;expectedDuration:number;blackFrames:boolean;referenceIntrusion:'pass'|'fail'|'unknown';continuity:'pass'|'fail'|'unknown';content:'pass'|'fail'|'unknown'};
const HASH=/^[a-f0-9]{64}$/;
export function checkSerialPreflight(p:Preflight):string[]{
 const errors:string[]=[];
 if(p.workflowId!=='2111873804908716033'||p.mode!=='plus')errors.push('CHANNEL_MISMATCH');
 if(!p.prompt.trim())errors.push('EMPTY_PROMPT');
 if(/@image\d+|\bS[1-9]\d*\b/i.test(p.prompt))errors.push('AMBIGUOUS_REFERENCE_ALIASES');
 if(p.warnings.some(w=>/UNBOUND_MENTION|未解析/.test(w)))errors.push('UNBOUND_MENTION');
 if(!p.bindingsComplete)errors.push('ASSET_BINDING_INCOMPLETE');
 if(!p.references.length||p.references.length>9)errors.push('REFERENCE_COUNT');
 if(p.previousRequired){
  const t=p.tail;
  if(!t||!p.previousTaskId||t.sourceTaskId!==p.previousTaskId||!HASH.test(t.videoHash)||t.videoHash!==t.acceptedVideoHash||!Number.isInteger(t.frameCount)||t.frameCount<1||t.frameIndex!==t.frameCount-1||t.firstReference!==p.references[0])errors.push('REAL_TAIL_NOT_VERIFIED');
 }
 return errors;
}
export function checkSerialQuality(q:Quality,scope:'strict'|'technical'='strict'):string[]{
 const errors:string[]=[];
 if(q.nodeId!=='91'||!HASH.test(q.videoHash))errors.push('OUTPUT_EVIDENCE_INVALID');
 if(!q.decodable||q.blackFrames)errors.push('VIDEO_DECODE_OR_BLACK_FRAME');
 if(!Number.isFinite(q.width)||!Number.isFinite(q.height)||q.width<=0||q.height<=0||q.width!==q.expectedWidth||q.height!==q.expectedHeight)errors.push('VIDEO_SIZE');
 if(!Number.isFinite(q.duration)||!Number.isFinite(q.expectedDuration)||q.duration<=0||q.expectedDuration<=0||Math.abs(q.duration-q.expectedDuration)>0.25)errors.push('VIDEO_DURATION');
 for(const field of ['referenceIntrusion','continuity'] as const)if(q[field]!=='pass')errors.push(field+':'+q[field]);
 if(scope==='strict'&&q.content!=='pass')errors.push('content:'+q.content);
 return errors;
}
export type Event=
 |{type:'reserve';attemptId:string;preflight:Preflight;submissionAdapterApproved:boolean}
 |{type:'accepted';attemptId:string;taskId:string}
 |{type:'uncertain';attemptId:string}
 |{type:'received';taskId:string}
 |{type:'quality';quality:Quality}
 |{type:'confirmed-absent';attemptId:string;auditId:string};
export function transitionShot(state:ShotState,event:Event):ShotState{
 const s={...state};
 if(event.type==='reserve'){
  if(s.phase!=='ready')throw Error('DUPLICATE_SUBMISSION_BLOCKED');
  if(!event.submissionAdapterApproved)throw Error('WORKFLOW_LOCK_SUBMISSION_BLOCKED');
  const errors=checkSerialPreflight(event.preflight);if(errors.length)throw Error(errors.join(';'));
  if(!event.attemptId)throw Error('ATTEMPT_ID_REQUIRED');
  return {...s,phase:'submitting',attempt:s.attempt+1,attemptId:event.attemptId,taskId:undefined,reason:undefined};
 }
 if(event.type==='accepted'){
  if(event.attemptId!==s.attemptId||!/^\d{1,30}$/.test(event.taskId))throw Error('TASK_ASSOCIATION_MISMATCH');
  if(s.taskId&&s.taskId!==event.taskId)throw Error('CONFLICTING_TASK');
  if(s.taskId===event.taskId&&['waiting','review','passed'].includes(s.phase))return s;
  if(!['submitting','blocked'].includes(s.phase)||s.phase==='blocked'&&s.reason!=='SUBMISSION_UNKNOWN')throw Error('INVALID_TRANSITION');
  return {...s,phase:'waiting',taskId:event.taskId,reason:undefined};
 }
 if(event.type==='uncertain'){
  if(s.attemptId!==event.attemptId)throw Error('ATTEMPT_MISMATCH');
  if(s.taskId)return s;
  if(s.phase!=='submitting')throw Error('INVALID_TRANSITION');
  return {...s,phase:'blocked',reason:'SUBMISSION_UNKNOWN'};
 }
 if(event.type==='confirmed-absent'){
  // Caller must validate a full upstream absence audit before emitting this event.
  if(s.phase!=='blocked'||s.reason!=='SUBMISSION_UNKNOWN'||s.taskId||s.attemptId!==event.attemptId||!event.auditId)throw Error('ABSENCE_NOT_CONFIRMED');
  return {...s,phase:'ready',reason:undefined};
 }
 if(event.type==='received'){
  if(event.taskId!==s.taskId)throw Error('TASK_ASSOCIATION_MISMATCH');
  if(['review','passed'].includes(s.phase))return s;
  if(s.phase!=='waiting')throw Error('INVALID_TRANSITION');
  return {...s,phase:'review'};
 }
 if(s.phase!=='review'||event.quality.taskId!==s.taskId)throw Error('QUALITY_TASK_MISMATCH');
 const failures=checkSerialQuality(event.quality);
 return failures.length?{...s,phase:'blocked',reason:failures.join(';')}:{...s,phase:'passed',acceptedHash:event.quality.videoHash,reason:undefined};
}
export function nextSerialShot(shots:ShotState[]):ShotState|undefined{
 // A failed, unknown, in-flight or unreviewed shot blocks every later shot.
 return shots.find(s=>s.phase!=='passed');
}
