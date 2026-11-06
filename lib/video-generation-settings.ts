export const H3_VIDEO_SPECS = [
 {value:"16:9 / 480p",ratio:"16:9",resolution:"480p",width:864,height:480},
 {value:"9:16 / 480p",ratio:"9:16",resolution:"480p",width:480,height:864},
 {value:"16:9 / 768p",ratio:"16:9",resolution:"768p",width:1376,height:768},
 {value:"9:16 / 768p",ratio:"9:16",resolution:"768p",width:768,height:1376},
 {value:"16:9 / 1024p",ratio:"16:9",resolution:"1024p",width:1824,height:1024},
 {value:"9:16 / 1024p",ratio:"9:16",resolution:"1024p",width:1024,height:1824},
 {value:"16:9 / 1080p",ratio:"16:9",resolution:"1080p",width:1920,height:1088},
 {value:"9:16 / 1080p",ratio:"9:16",resolution:"1080p",width:1088,height:1920},
] as const;
export function h3VideoRequest(prompt:string,files:Array<{fileName:string;mimeType?:string}>,duration:number,spec:string){
 const selected=H3_VIDEO_SPECS.find(item=>item.value===spec);if(!selected)throw new Error("请选择有效的视频画幅与清晰度");
 if(!Number.isFinite(duration)||duration<1||duration>30)throw new Error("H3 时长须为 1–30 秒");
 if(files.length>9)throw new Error("H3 最多支持 9 张参考图片");
 if(files.some(file=>file.mimeType&&!file.mimeType.startsWith("image/")))throw new Error("当前 H3 工作流仅接入图片参考");
 return {prompt,files,duration,ratio:selected.ratio,resolution:selected.resolution};
}
