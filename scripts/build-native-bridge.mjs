import {build} from 'vite';
import path from 'node:path';
const root=process.cwd();
await build({configFile:false,root,publicDir:false,build:{target:'es2022',minify:true,lib:{entry:{'native-workflow':path.join(root,'lib/native-workflow-bridge.ts'),'project-access':path.join(root,'lib/native-project-access.ts')},formats:['es'],fileName:(_format,name)=>name+'.js'},outDir:path.join(root,'public/tk-native-bridge'),emptyOutDir:true,rollupOptions:{output:{chunkFileNames:'[name]-[hash].js'}}}});
