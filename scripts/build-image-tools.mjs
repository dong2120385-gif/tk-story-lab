import {build} from 'vite';
import fs from 'node:fs/promises';import path from 'node:path';
const root=process.cwd(),out=path.join(root,'public/image-tools');
await build({configFile:false,root,publicDir:false,build:{target:'es2022',minify:true,lib:{entry:path.join(root,'lib/image-upscale-client.ts'),formats:['es'],fileName:'image-upscale'},outDir:out,emptyOutDir:true,rollupOptions:{output:{chunkFileNames:'[name]-[hash].js'}}}});
for(const scale of [2,4])await fs.cp(path.join(root,`node_modules/@upscalerjs/esrgan-medium/models/x${scale}`),path.join(out,`models/x${scale}`),{recursive:true});
await fs.copyFile(path.join(root,'node_modules/@upscalerjs/esrgan-medium/LICENSE'),path.join(out,'ESRGAN-LICENSE.txt'));
