// Optional offline preparation of the isolated wildlife comparison. See notes/wildlife.md.
import {readFile, mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {NodeIO} from '@gltf-transform/core';
import {dedup, prune, resample, weld} from '@gltf-transform/functions';

const hashes = {
  Deer: '0c1a5a5d55ec13ca7899dd3a57256724cd9fca4e',
  Horse: 'c93b598005fd4a6163f12782eeb31b10b6e4bc48',
  Stag: '18927223c253a8ac497a442c1a419d3c287fb84c',
  Wolf: 'c54b02936167a3b0d9a7e8d467432ba4fa788d6b',
};
const source=process.argv[2];
if (!source) throw Error('Pass the path to the Quaternius animals_pack directory');
const io=new NodeIO();
await mkdir('site/wildlife',{recursive:true});
for(const [name,expected] of Object.entries(hashes)) {
  const data=await readFile(join(source,name+'.glb'));
  const hash=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
  if(hash!==expected)throw Error('Unexpected model revision for '+name);
  const doc=await io.readBinary(data), root=doc.getRoot();
  for(const clip of root.listAnimations()){
    const label=clip.getName().split('|').at(-1);
    if(['Idle','Walk','Gallop','Eating'].includes(label))clip.setName(label);
    else clip.dispose();
  }
  if(root.listAnimations().length!==4)throw Error('Missing clip in '+name);
  for(const mat of root.listMaterials())mat.setMetallicFactor(0).setRoughnessFactor(.78);
  await doc.transform(resample({tolerance:1e-4}),weld(),dedup(),prune());
  await io.write('site/wildlife/'+name+'.glb',doc);
}
