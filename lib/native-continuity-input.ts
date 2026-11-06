import type {NodeOverride} from './runninghub';
// The array order in an upload request is not proof of the actual model slot.
export function assertNativeFirstReference(workflow:Record<string,unknown>,overrides:NodeOverride[],fileName:string,index=0){
 const h3=Object.values(workflow).find((value:any)=>/minimax.*h3.*reference.*video/i.test(String(value?.class_type||''))) as {inputs?:Record<string,unknown>}|undefined;
 const slot='ref_images.ref_image_'+index;
 const first=h3?.inputs?.[slot];
 if(!Array.isArray(first))throw new Error('无法定位 H3G1 的首张参考图输入；未提交。');
 const loaders=new Set<string>(),visited=new Set<string>();
 function walk(id:string){if(visited.has(id))return;visited.add(id);const node=workflow[id] as {class_type?:string;inputs?:Record<string,unknown>}|undefined;if(!node)return;if(/loadimage/i.test(String(node.class_type||'').replace(/[^a-z]/gi,''))&&node.inputs&&'image'in node.inputs){loaders.add(id);return}for(const value of Object.values(node.inputs||{}))if(Array.isArray(value)&&value.length===2&&(typeof value[0]==='string'||typeof value[0]==='number'))walk(String(value[0]))}
 walk(String(first[0]));
 if(loaders.size!==1)throw new Error('H3G1 首图路径不唯一；未提交。');
 const loaderId=[...loaders][0],values=overrides.filter(item=>item.nodeId===loaderId&&item.fieldName==='image').map(item=>String(item.fieldValue));
 if(!values.length||values.some(value=>value!==fileName))throw new Error('实际首图节点未绑定上一镜真实尾帧；未提交。');
 return{h3ReferenceSlot:slot,loaderNodeId:loaderId,fileName};
}
