import type {Shot} from "./story-store";
// A copied storyboard is a new request, never another pointer to an old task.
export function copyShotDraft(source:Shot,id:string,title:string):Shot{
 const {taskId,taskStartedAt,generationModel,resultUrl,assetBlobKey,soundOptimized,continuitySource,acceptedSourceTaskId,...draft}=source;
 return {...draft,id,title,status:"待生成"};
}
