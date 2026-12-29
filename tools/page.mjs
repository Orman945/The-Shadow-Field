// Makes a private test page folder: node tools/page.mjs <out folder> "<title>"   (adds a test-only key B: next armor and sword level)
import{build}from'esbuild';import fs from'fs';
const[out,title]=process.argv.slice(2),E='import"../js/main.js";addEventListener("keydown",e=>{const g=globalThis.game;if(e.code!=="KeyB"||e.repeat||g?.state!=="play")return;const L=g.realm.s.armor%4+1;g.realm.s.armor=g.realm.s.sword=L;g.k.broken=false;g.k.crack.value=0;for(const c of[g.k.cape,g.k.front,g.k.back]){c.fresh=true;c.loose=false;c.mesh.visible=true}g.realm.look();g.hud();g.ride.say("Armor and sword, level "+L+" of 4",2.5)});';
const r=await build({stdin:{contents:E,resolveDir:'tools'},bundle:true,minify:true,format:'esm',write:false,target:'es2022'});
fs.rmSync(out,{recursive:true,force:true});for(const d of['js','assets/castle','licenses'])fs.mkdirSync(`${out}/${d}`,{recursive:true});
fs.writeFileSync(`${out}/js/main.js`,r.outputFiles[0].text);
const A={ways:fs.readFileSync('assets/ways.bin').toString('base64')};for(const f of fs.readdirSync('assets/sounds'))A['sounds/'+f.replace('.mp3','')]=fs.readFileSync('assets/sounds/'+f).toString('base64');
fs.writeFileSync(`${out}/js/pack.js`,'globalThis.__ASSETS='+JSON.stringify(A));
for(const f of fs.readdirSync('assets'))if(f.endsWith('.glb'))fs.copyFileSync('assets/'+f,`${out}/assets/${f}`);
for(const d of['assets/castle','licenses'])for(const f of fs.readdirSync(d))fs.copyFileSync(`${d}/${f}`,`${out}/${d}/${f}`);
let h=fs.readFileSync('index.html','utf8').replace(/<title>.*?<\/title>/,`<title>${title}</title>`).replace(/<script type="importmap">.*?<\/script>\n/s,'').replace('<script type="module" src="./js/main.js">','<script src="./js/pack.js"></script>\n<script type="module" src="./js/main.js">').replace('<dt>Esc</dt>','<dt>B</dt><dd>test key: next armor and sword level, 1 to 4</dd><dt>Esc</dt>');
h=h.replace(/<meta name="claude:search" content=".*?">/,'<meta name="claude:search" content="The Shadow Field, calmer fire test, is a private test version of a 3D third-person action game. You start as an old knight in a castle on an island, cross a bridge to a grassland, ride a dragon, fight packs of shadow animals for gold, upgrade armor and sword at an armory, and face a boss inside a smoking mountain. Mouse and keyboard.">');
fs.writeFileSync(`${out}/index.html`,h);
