import fs from 'node:fs/promises';
import { pages } from '../src/data/pages.mjs';
import revisions from '../src/data/content-revisions.json' with {type:'json'};
import { contentRevisionHash } from './lib/content-revisions.mjs';
const args = process.argv.slice(2);
const initial = args.includes('--init');
const minor = args.includes('--minor');
const targets = args.filter(arg => !arg.startsWith('--'));
if (args.some(arg => arg.startsWith('--') && !['--init','--minor'].includes(arg))) throw new Error('Unknown flag');
if(targets.some(target => !pages.some(p => p.output === target))) throw new Error('Unknown page output');
const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Oslo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
for(const page of pages.filter(p => !targets.length || targets.includes(p.output))) {
  const hash = contentRevisionHash(await fs.readFile(page.source,'utf8'), page);
  if(revisions[page.output]?.hash === hash) continue;
  revisions[page.output] = {hash,lastModified:initial || minor ? revisions[page.output]?.lastModified || null : today};
  console.log(`${page.output}: ${revisions[page.output].lastModified || 'historical date unverified; omitted'}`);
}
await fs.writeFile('src/data/content-revisions.json',JSON.stringify(revisions,null,2)+'\n');
