import {assetStorageKey} from "./asset-key";
export function versionedAssetUrl(url:string,revision?:string){
 if(!revision)return url;
 const [path,query=""]=url.split("?"),params=new URLSearchParams(query);
 params.set("v",revision.replace(/^"|"$/g,""));return path+"?"+params.toString();
}
export function assetVersionKey(key:string,revision:string){return key+"/versions/"+encodeURIComponent(revision)}
export function storedImageHeaders(object:{etag:string;httpMetadata?:{contentType?:string}}){
 return {"Content-Type":object.httpMetadata?.contentType||"application/octet-stream","Cache-Control":"private, no-store, max-age=0",ETag:'"'+object.etag+'"'}
}
export async function persistStoredImage(bucket:Pick<R2Bucket,"put">,file:File,projectId:string,episodeId:string,assetType:string,assetName:string){
 const key=assetStorageKey(projectId,episodeId,assetType,assetName),options={httpMetadata:{contentType:file.type||"image/png"}};
 const object=await bucket.put(key,file.stream(),options);
 if(!object)throw new Error("参考图未能保存，请重试");
 await bucket.put(assetVersionKey(key,object.etag),file.stream(),options);
 return {key,revision:object.etag,stableUrl:versionedAssetUrl("/api/assets?key="+encodeURIComponent(key),object.etag)};
}
