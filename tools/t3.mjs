// a bot plays the real game: checks that kills, damage, waves, win and death all work
import{start}from'./play.mjs';const mode=process.argv[2];const o=await start(480,270);
await o.pg.evaluate(()=>{game.begin(0,0);game.locked=true;game.k.pos.set(-20,0,10);game.realm.zone='field';game.realm.out=0;game.draw=()=>{};});
const r=await o.pg.evaluate(mode=>{const g=game,log=[];let st=0,miss=[],cur=null;const os=g.k.startAttack.bind(g.k);g.k.startAttack=()=>{const r=os();if(r){st++;}return r};const log2=[];let min=100,swings=0,last=-1,t0=performance.now();for(let i=0;i<60*400;i++){
 if(g.state!=='play')break;const k=g.k;let n=null,d=99;for(const b of g.beasts.list)if(!b.dead){const L=b.pos.distanceTo(k.pos);if(L<d){d=L;n=b}}
 if(n){g.yaw=Math.atan2(n.pos.x-k.pos.x,n.pos.z-k.pos.z)}
 g.keys.clear();if(mode==='fight'&&n){if(d>3.4)g.keys.add('KeyW');else if(!k.attack&&n.state!=='form'){g.swing();swings++}if(n.state==='lunge'&&n.t<.05&&Math.random()<.5)g.dodge()}
 const had=g.k.attack,kk=g.kills;g.update(1/60);if(had&&had!==cur){cur=had;cur.k0=kk;cur.n=n?.kind+' '+n?.state+' '+d.toFixed(1)}if(cur&&g.k.attack!==cur){if(g.kills===cur.k0)miss.push(cur.n);cur=null}min=Math.min(min,g.hp);if(g.wave!==last){last=g.wave;log.push([+(i/60).toFixed(0),'wave',g.wave,'kills',g.kills,'hp',g.hp|0])}
 for(const b of g.beasts.list)if(!isFinite(b.pos.x))return'NaN';if(!isFinite(k.tip.x)||!isFinite(k.cape.p[80].x))return'NaN knight '+i}
 return{started:st,miss:miss.slice(0,25),nmiss:miss.length,log,state:g.state,ended:g.ended,kills:g.kills,min,swings,ms:(performance.now()-t0)|0,title:document.getElementById('ptitle').textContent}},mode);console.log(mode,JSON.stringify(r));await o.close();
