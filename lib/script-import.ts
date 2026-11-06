export const MAX_SCRIPT_FILE_BYTES=10*1024*1024;
export const MAX_SCRIPT_CHARACTERS=150000;

export async function readScriptFile(file:File):Promise<string>{
 if(file.size>MAX_SCRIPT_FILE_BYTES)throw new Error("剧本文件不能超过 10MB");
 const ext=file.name.toLowerCase().split(".").pop();
 let text="";
 if(ext==="txt"||ext==="md")text=await file.text();
 else if(ext==="xlsx"||ext==="csv"){
  const XLSX=await import("xlsx");
  const book=ext==="csv"?XLSX.read(await file.text(),{type:"string"}):XLSX.read(await file.arrayBuffer(),{type:"array"});
  text=book.SheetNames.map(name=>{
   const rows=XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name],{header:1,defval:"",blankrows:false});
   return "【工作表："+name+"】\n"+rows.map(row=>row.map(cell=>String(cell??"")).join("｜")).join("\n");
  }).join("\n\n");
 }else if(ext==="docx"){
  const mammoth=await import("mammoth");
  text=(await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value;
 }else if(ext==="pdf"){
  const[pdfjs,worker]=await Promise.all([import("pdfjs-dist"),import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())});
  try{
   const pdf=await task.promise;
   const pages:string[]=[];
   let length=0;
   for(let i=1;i<=pdf.numPages;i++){
    const page=await pdf.getPage(i),content=await page.getTextContent();
    const text=content.items.map(item=>"str" in item?item.str+(item.hasEOL?"\n":" "):"").join("");
    pages.push(text);length+=text.length;page.cleanup();
    if(length>MAX_SCRIPT_CHARACTERS)throw new Error("剧本内容不能超过 15 万字");
   }
   text=pages.join("\n\n");
  }finally{await task.destroy()}
  if(!text.trim())throw new Error("PDF 没有可提取的文字；扫描件请先转成文字后导入");
 }else throw new Error("请选择 TXT、MD、DOCX、XLSX、CSV 或 PDF 文件");
 text=text.replace(/\u0000/g,"").replace(/\r\n?/g,"\n").trim();
 if(!text)throw new Error("文件中未识别到剧本文字");
 if(text.replace(/\s/g,"").length>MAX_SCRIPT_CHARACTERS)throw new Error("剧本内容不能超过 15 万字");
 return text;
}
