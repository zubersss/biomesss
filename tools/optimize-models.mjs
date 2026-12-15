// Run before packaging models. Raw inputs stay intact. KTX2 requires KTX-Software.
import {readdir, mkdir, rename, rm} from 'node:fs/promises';
import {resolve, join, dirname, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const here = fileURLToPath(new URL('../',import.meta.url));
const cli = join(here,'node_modules/@gltf-transform/cli/bin/cli.js');
const source = resolve(process.argv[2] || join(here,'site/assets'));
const out = resolve(process.argv[3] || join(source,'mobile'));
const format = process.env.MODEL_TEXTURE || 'webp';
if (!['webp','ktx2'].includes(format) || !relative(source,out)) throw Error('Check MODEL_TEXTURE and output folder');
let count=0;
async function walk(dir){
  for(const item of await readdir(dir,{withFileTypes:true})){
    const file=join(dir,item.name);
    if(item.isDirectory()){if(relative(out,file))await walk(file);continue;}
    if(!item.isFile() || !/\.glb$/i.test(file))continue;
    const dest=join(out,relative(source,file)), tmp=dest+'.building.glb';
    await mkdir(dirname(dest),{recursive:true});
    try{
      execFileSync(process.execPath,[cli,'optimize',file,tmp,'--compress','meshopt','--texture-compress',format,'--texture-size','1024'],{stdio:'inherit'});
      execFileSync(process.execPath,[cli,'validate',tmp],{stdio:'inherit'});
      await rename(tmp,dest);
      count++;
    }finally{await rm(tmp,{force:true});}
  }
}
await walk(source);
console.log('Mobile GLBs built',count,'from',source);
