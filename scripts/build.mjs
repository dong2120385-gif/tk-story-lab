import {execFileSync} from 'node:child_process';
for(const args of [['scripts/build-native-bridge.mjs'],['scripts/build-image-tools.mjs'],['scripts/prepare-native-client.mjs'],['scripts/prepare-duck-bridge.mjs'],['scripts/run-framework.mjs','build']])execFileSync(process.execPath,args,{cwd:process.cwd(),stdio:'inherit',env:process.env});
