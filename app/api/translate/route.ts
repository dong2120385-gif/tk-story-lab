import {NextResponse} from "next/server";

export const dynamic="force-dynamic";

function chunks(text:string,limit=380){
 const parts=text.split(/(\n{2,})/),result:string[]=[];let current="";
 for(const part of parts){
  if(current&&current.length+part.length>limit){result.push(current);current=""}
  if(part.length<=limit){current+=part;continue}
  for(let offset=0;offset<part.length;offset+=limit){if(current){result.push(current);current=""}result.push(part.slice(offset,offset+limit))}
 }
 if(current)result.push(current);
 return result;
}

type BingAuth={key:string;token:string;ig:string;expiresAt:number};
let bingAuth:BingAuth|undefined;

async function getBingAuth(){
 if(bingAuth&&bingAuth.expiresAt>Date.now()+60_000)return bingAuth;
 const response=await fetch("https://www.bing.com/translator",{headers:{"User-Agent":"Mozilla/5.0"},cache:"no-store"});
 if(!response.ok)throw new Error(`Bing 翻译初始化失败（${response.status}）`);
 const html=await response.text(),helper=html.match(/params_AbusePreventionHelper\s*=\s*\[(\d+),"([^"]+)",(\d+)\]/),ig=html.match(/IG:"([^"]+)"/);
 if(!helper||!ig)throw new Error("Bing 翻译初始化数据缺失");
 bingAuth={key:helper[1],token:helper[2],ig:ig[1],expiresAt:Date.now()+Math.min(Number(helper[3])||3_000_000,3_000_000)};
 return bingAuth;
}

async function translateWithBing(text:string,target:"zh-CN"|"en"){
 const auth=await getBingAuth(),url=new URL("https://www.bing.com/ttranslatev3");
 url.searchParams.set("isVertical","1");url.searchParams.set("IG",auth.ig);url.searchParams.set("IID","translator.5028.1");
 const body=new URLSearchParams({fromLang:target==="en"?"zh-Hans":"en",to:target==="en"?"en":"zh-Hans",text,key:auth.key,token:auth.token});
 const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8","User-Agent":"Mozilla/5.0"},body});
 if(!response.ok){bingAuth=undefined;throw new Error(`Bing 翻译失败（${response.status}）`)}
 const data=await response.json() as Array<{translations?:Array<{text?:string}>}>;
 const translated=String(data?.[0]?.translations?.[0]?.text||"");if(!translated)throw new Error("Bing 翻译没有返回内容");return translated;
}

async function translateWithMyMemory(text:string,target:"zh-CN"|"en"){
 const url=new URL("https://api.mymemory.translated.net/get");
 url.searchParams.set("langpair",target==="en"?"zh-CN|en":"en|zh-CN");url.searchParams.set("q",text);
 const response=await fetch(url,{headers:{Accept:"application/json"}});
 if(!response.ok)throw new Error(`翻译服务暂时不可用（${response.status}）`);
 const data=await response.json() as {responseData?:{translatedText?:string};responseStatus?:number|string};
 const translated=String(data.responseData?.translatedText||"");
 if(!translated||Number(data.responseStatus||200)>=400)throw new Error("翻译服务没有返回有效内容");
 return translated;
}

async function translateWithGoogle(text:string,target:"zh-CN"|"en"){
 const url=new URL("https://translate.googleapis.com/translate_a/single");
 url.searchParams.set("client","gtx");url.searchParams.set("sl",target==="en"?"zh-CN":"en");url.searchParams.set("tl",target==="en"?"en":"zh-CN");url.searchParams.set("dt","t");url.searchParams.set("q",text);
 const response=await fetch(url,{headers:{Accept:"application/json","Accept-Charset":"utf-8","User-Agent":"Mozilla/5.0"},cache:"no-store"});
 if(!response.ok)throw new Error(`Google 翻译失败（${response.status}）`);
 const data=await response.json() as unknown;
 if(!Array.isArray(data)||!Array.isArray(data[0]))throw new Error("Google 翻译没有返回有效内容");
 const translated=(data[0] as unknown[]).map(segment=>Array.isArray(segment)?String(segment[0]||""):"").join("");
 if(!translated.trim())throw new Error("Google 翻译没有返回有效内容");
 return translated;
}

async function translateWithTK(text:string,target:"zh-CN"|"en"){
 const apiKey=process.env.RUNNINGHUB_API_KEY;if(!apiKey)throw new Error("TK API Key 未配置");
 const instruction=target==="en"?"Translate the following H3 video prompt from Chinese to English.":"将下面的 H3 视频提示词从英文翻译成中文。";
 const system=`${instruction} Preserve every timestamp, paragraph break, placeholder like ZXQREF0QXZ, shot structure and punctuation layout. Return only the translated prompt, with no explanation.`;
 let lastError="TK 翻译不可用";
 for(const base of ["https://llm.runninghub.ai/v1","https://llm.runninghub.cn/v1"]){
  try{const response=await fetch(`${base}/chat/completions`,{method:"POST",headers:{Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json"},body:JSON.stringify({model:"qwen/qwen3.8-flash-next",temperature:0,messages:[{role:"system",content:system},{role:"user",content:text}]})});const data=await response.json().catch(()=>null) as {choices?:Array<{message?:{content?:string}}> ;error?:{message?:string}}|null;if(!response.ok)throw new Error(data?.error?.message||`TK LLM 请求失败（${response.status}）`);const translated=String(data?.choices?.[0]?.message?.content||"").trim();if(translated)return translated}catch(error){lastError=error instanceof Error?error.message:lastError}
 }
 throw new Error(lastError);
}

async function translateChunk(text:string,target:"zh-CN"|"en"){
 return translateWithMyMemory(text,target);
}

function isValidTranslation(text:string,target:"zh-CN"|"en"){
 if(!text.trim()||/[�]|(?:Ã.|Â.|â€|ðŸ)/u.test(text))return false;
 const han=(text.match(/[\p{Script=Han}]/gu)||[]).length,letters=(text.match(/[\p{L}]/gu)||[]).length;
 return target==="en"?letters>0&&han/letters<0.35:han>=Math.min(12,Math.max(2,Math.floor(letters*0.08)));
}

export async function POST(request:Request){
 try{
  const body=await request.json() as {text?:string;target?:string},text=String(body.text||"").trim(),target=body.target==="zh-CN"?"zh-CN":"en";
  if(!text)return NextResponse.json({error:"提示词为空"},{status:400});
  const protectedValues:string[]=[];
  const protectedText=text.replace(/@[\p{L}\p{N}_-]+/gu,value=>{const token=`__RHREF${protectedValues.length}__`;protectedValues.push(value);return token});
  let translated="";
  try{const translatedParts:string[]=[];for(const part of chunks(protectedText))translatedParts.push(await translateChunk(part,target));translated=translatedParts.join("")}catch{translated=await translateWithTK(protectedText,target)}
  translated=translated.replace(/__\s*RHREF\s*(\d+)\s*__/gi,(_,index)=>protectedValues[Number(index)]||"");
  if(!isValidTranslation(translated,target))throw new Error("翻译结果校验失败，原文已保留，请重试");
  return NextResponse.json({text:translated},{headers:{"Content-Type":"application/json; charset=utf-8"}});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"提示词翻译失败"},{status:500})}
}
