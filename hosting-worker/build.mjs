import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const ui=process.argv[2]||'../frontend/dist';
const out=process.argv[3]||'dist/server';
const assets={};
for(const [name,type] of Object.entries({'index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8','style.css':'text/css; charset=utf-8','mark.svg':'image/svg+xml'})){
  assets['/'+name]={type,body:await readFile(path.join(ui,name),'utf8')};
}
const desk=(await readFile('desk.mjs','utf8')).replaceAll('export function','function');
const worker=(await readFile('worker.mjs','utf8')).split('\n').filter(line=>!line.startsWith('import ')).join('\n');
await mkdir(out,{recursive:true});
await writeFile(path.join(out,'index.js'),'const assets='+JSON.stringify(assets)+';\n'+desk+'\n'+worker);
