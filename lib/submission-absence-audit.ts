// Only an authenticated operator may apply a fresh, same-account billing audit.
// Time passing or a missing taskId alone is never enough to clear a submission.
export function validateAbsentSubmission(record:any,job:any,audit:any,accountId:string,now=Date.now()){
 if(record.status!=='UNKNOWN'||record.taskId||record.submissionStage!=='CREATE_REQUESTED'||job?.taskId||job?.callback)throw Error('任务已有进展或不属于待核对提交，不能解除');
 if(!job||!Number.isFinite(Date.parse(record.createdAt))||now-Date.parse(record.createdAt)<15*60000)throw Error('提交仍在保护期，不能解除');
 if(audit?.source!=='runninghub-task-bill'||audit.accountId!==accountId||audit.workflowId!=='2111873804908716033'||audit.noMatchingTask!==true||audit.allStatuses!==true||audit.allSources!==true)throw Error('缺少同账号完整任务记录核对');
 const checked=Date.parse(audit.checkedAt),from=Date.parse(audit.rangeStart),to=Date.parse(audit.rangeEnd),created=Date.parse(record.createdAt);
 if(![checked,from,to].every(Number.isFinite)||checked>now+30000||now-checked>10*60000||from>created||to<checked||checked<created+15*60000)throw Error('核对时间范围不完整或已失效');
 if(!/^\d{16,30}$/.test(audit.latestTaskId||'')||!Number.isInteger(audit.totalRecords)||audit.totalRecords<0)throw Error('缺少任务列表核对依据');
}
