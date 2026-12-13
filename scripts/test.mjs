import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--module','commonjs','--moduleResolution','node','--esModuleInterop','--target','ES2022','--jsx','react-jsx','--skipLibCheck','--rootDir','.','--outDir','.cache/test-build','tests/security.test.ts'],{stdio:'inherit'});
execFileSync(process.execPath,['--test','.cache/test-build/tests/security.test.js'],{stdio:'inherit'});
