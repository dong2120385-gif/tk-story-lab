import {requireNativeOwner} from '@/lib/native-session';
import {storyPost} from '@/lib/runninghub-story';
import {clearAssetPicture,restoreAssetPicture,originalImageUrl} from '@/lib/asset-image-clears';
export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 await requireNativeOwner();const body=await request.json();
 const imageUrl=originalImageUrl(String(body.imageUrl||''));if(!/^https:\/\//.test(imageUrl))throw Error('图片地址无效');
 if(body.action==='restore'){await restoreAssetPicture(imageUrl);return Response.json({ok:true})}
 const episodeId=String(body.episodeId||'');if(!/^[1-9][0-9]{0,19}$/.test(episodeId))throw Error('剧集编号无效');
 const assets=await storyPost<any[]>('/aivideo/assets/list-by-episode',{episodeId,trimOutfits:false});
 const asset=assets.find(a=>a.variants?.some((v:any)=>v.imageUrl&&originalImageUrl(v.imageUrl)===imageUrl));
 const variant=asset?.variants?.find((v:any)=>v.imageUrl&&originalImageUrl(v.imageUrl)===imageUrl);
 if(!asset||!variant)throw Error('当前图片已变化，请刷新后重试');
 if(asset.generatingTasks?.length)throw Error('素材正在生成，请结束后再清空');
 await clearAssetPicture({assetId:String(asset.id),variantId:String(variant.id),imageUrl,clearedAt:new Date().toISOString()});
 return Response.json({ok:true,assetId:String(asset.id),variantId:String(variant.id)});
 }catch(error){return Response.json({ok:false,error:error instanceof Error?error.message:'图片清空失败'},{status:400})}}
