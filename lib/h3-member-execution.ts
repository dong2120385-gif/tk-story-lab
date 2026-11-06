import type {NodeOverride} from './runninghub';

// RunningHub's web runner reads promptContent.prompt during task creation.
// Only the execution copy receives shot inputs. No canvas metadata is required.
export function h3MemberExecution(workflow:Record<string,unknown>, overrides:NodeOverride[], clientId:string){
 const prompt=structuredClone(workflow) as Record<string,{inputs:Record<string,unknown>}>;
 for(const {nodeId,fieldName,fieldValue} of overrides){
  const inputs=prompt[nodeId]?.inputs;
  if(!inputs||!Object.hasOwn(inputs,fieldName))throw Error('H3G1 找不到执行输入：#'+nodeId+'.'+fieldName);
  inputs[fieldName]=fieldValue;
 }
 // Autogrow reference groups are consumed as ordered dictionaries. Canonicalize
 // only their serialization order in this run copy; retain every key/value/link.
 // Saved canvases can list slots as 0,1,6,7,8,2,3,4,5 after adding more sockets.
 for(const node of Object.values(prompt)){
  const typed=node as typeof node & {class_type?:string};
  if(!/minimax.*h3.*reference.*video/i.test(typed.class_type||''))continue;
  const entries=Object.entries(node.inputs),slots=entries.filter(([key])=>/^ref_images\.ref_image_\d+$/.test(key));
  slots.sort(([a],[b])=>Number(a.match(/\d+$/)![0])-Number(b.match(/\d+$/)![0]));
  if(slots.some(([key],index)=>key!=='ref_images.ref_image_'+index))throw Error('H3G1 执行图片槽位不连续，未提交。');
  let index=0;
  node.inputs=Object.fromEntries(entries.map(entry=>/^ref_images\.ref_image_\d+$/.test(entry[0])?slots[index++]:entry));
 }
 return JSON.stringify({client_id:clientId,prompt,extra_data:{},number:0});
}
