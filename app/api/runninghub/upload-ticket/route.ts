import {NextResponse} from "next/server";
import {storyPost} from "@/lib/runninghub-story";

export const dynamic="force-dynamic";

const enc=new TextEncoder();
const hex=(data:ArrayBuffer)=>Array.from(new Uint8Array(data)).map(x=>x.toString(16).padStart(2,"0")).join("");
async function sha1(value:string){return hex(await crypto.subtle.digest("SHA-1",enc.encode(value)))}
async function hmac(key:BufferSource,value:string,raw=false){const cryptoKey=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-1"},false,["sign"]);const signed=await crypto.subtle.sign("HMAC",cryptoKey,enc.encode(value));return raw?signed:hex(signed)}

export async function POST(request:Request){
 try{
  const body=await request.json().catch(()=>({})) as {fileName?:string};
  const data=await storyPost<any>("/api/storage/getCredentials",{scene:"aivideo"});
  if(data?.type!=="cos"||!data?.accessKey||!data?.secretKey||!data?.sessionToken||!data?.bucket||!data?.region)throw new Error("TK 未返回可用的视频上传凭证");
  const fileName=String(body.fileName||"video.mp4"),ext=/\.(mp4|mov)$/i.exec(fileName)?.[0]?.toLowerCase()||".mp4",objectKey=`aivideo/videos/${Date.now()}-${crypto.randomUUID().slice(0,8)}${ext}`,host=`${data.bucket}.cos.${data.region}.myqcloud.com`,now=Math.floor(Date.now()/1000),rawExpiry=Number(data.expiredTime||0),expires=Math.max(now+300,Math.min(now+2700,rawExpiry>1e12?Math.floor(rawExpiry/1000):rawExpiry||now+2700)),keyTime=`${now};${expires}`,httpString=`put\n/${objectKey}\n\nhost=${host}\n`,stringToSign=`sha1\n${keyTime}\n${await sha1(httpString)}\n`,signKey=await hmac(enc.encode(String(data.secretKey)),keyTime,true) as ArrayBuffer,signature=await hmac(signKey,stringToSign) as string,authorization=`q-sign-algorithm=sha1&q-ak=${data.accessKey}&q-sign-time=${keyTime}&q-key-time=${keyTime}&q-header-list=host&q-url-param-list=&q-signature=${signature}`,url=`https://${host}/${objectKey.split("/").map(encodeURIComponent).join("/")}`;
  return NextResponse.json({url,authorization,sessionToken:data.sessionToken});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"无法取得上传凭证"},{status:500})}
}
