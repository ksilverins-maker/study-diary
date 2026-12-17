// src/core.js의 자리표시자에 공통 계산 코드를 끼워 넣고 app.js 하나로 묶어요
import {readFileSync,writeFileSync} from 'fs';
import {build} from 'esbuild';
let src=readFileSync('src/core.js','utf8');
for(const k of ['HELPERS','FINE','UI'])src=src.replace(`/*__${k}__*/`,readFileSync(`src/${k.toLowerCase()}.js`,'utf8'));
writeFileSync('src/.merged.js',src);
await build({entryPoints:['src/.merged.js'],bundle:true,minify:true,format:'iife',target:'es2020',outfile:'app.js',legalComments:'none'});
console.log('built app.js');
