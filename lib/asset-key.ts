export function assetStorageKey(projectId:string,episodeId:string,assetType:string,assetName:string){
 return ["image-assets",projectId,episodeId,assetType,assetName].map(value=>encodeURIComponent(value.trim())).join("/")
}

export function assetStorageUrl(projectId:string,episodeId:string,assetType:string,assetName:string){
 return `/api/assets?key=${encodeURIComponent(assetStorageKey(projectId,episodeId,assetType,assetName))}`
}
