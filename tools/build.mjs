import{build}from'esbuild';import fs from'fs';
const r=await build({entryPoints:['js/main.js'],bundle:true,minify:true,format:'esm',write:false,target:'es2022'});let js=r.outputFiles[0].text.replaceAll('</script','<\\/script');
const A={};for(const n of['knight','sword','trees','wolf','bear','stag','boar','dragon','wealdgrim','oldman','king','mountain','island','statue','forged','firesword'])A[n]=fs.readFileSync(`assets/${n}.glb`).toString('base64');
A.ways=fs.readFileSync('assets/ways.bin').toString('base64');
for(const f of fs.readdirSync('assets/castle'))A['castle/'+f.replace('.webp','')]=fs.readFileSync('assets/castle/'+f).toString('base64');
for(const f of fs.readdirSync('assets/sounds'))A['sounds/'+f.replace('.mp3','')]=fs.readFileSync('assets/sounds/'+f).toString('base64');
let h=fs.readFileSync('index.html','utf8');h=h.replace(/<script type="importmap">.*?<\/script>\n/s,'').replace('<script type="module" src="./js/main.js"></script>',()=>`<script>globalThis.__ASSETS=${JSON.stringify(A)}</script>\n<script type="module">${js}</script>`);
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/The Shadow Field.html',h);console.log((h.length/1e6).toFixed(1)+' MB');
