import crypto from 'node:crypto';
export function patchNativeAssistant(original){
 const sha=crypto.createHash('sha256').update(original).digest('hex');
 if(sha!=='9ae5d2c01c7f234f1a6971836cd04faff0d27b6ac62dd32aad8fb8e05d865904')throw new Error('Original assistant source changed');
 let source=original;
 function replace(from,to){if(source.split(from).length!==2)throw new Error('Assistant boundary changed: '+from.slice(0,65));source=source.replace(from,to)}
 replace('const t=V(),n=new URL("/aivideo/agent/stream",t||window.location.origin);','const n=new URL("/api/runninghub/native/aivideo/agent/stream",window.location.origin);');
 return source;
}
