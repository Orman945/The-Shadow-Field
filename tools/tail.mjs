// How steady the dragon's tail is: node tools/tail.mjs   (walks and stops him late in a game, measures the jump of every joint per frame, and how deep the tail goes into the ground)
import{start}from'./play.mjs';const o=await start(160,90);
const r=await o.pg.evaluate(async()=>{const{heightAt}=await import('/js/world.js'),L=await import('/js/layout.js');const g=game,d=g.d;g.r.render=()=>{};g.begin(0,0);g.gap=1e9;const out=[];
 for(const T of[900]){for(const[x,z]of[[40,30],[-60,80],[10,-120],[120,60]]){d.reset(x,z,1);d.t=T;let when=0,rough=0,worst=0,jerk=0,deep=0,last=null,lv=null;const v=()=>d.root.position.clone();
  for(let i=0;i<60*24;i++){const s=i/60%6;d.ridden=true;d.ctl.speed=s<1.5?0:s<3?3.1:s<4.5?8.6:0;d.ctl.yaw=1+Math.sin(i/90)*1.2;d.ctl.lift=0;d.move(1/60,g.world);d.root.updateMatrixWorld(true);
   const inv=d.root.matrixWorld.clone().invert(),p=d.b.tail8.getWorldPosition(v()),q=p.clone().applyMatrix4(inv);if(last&&i>30){const w=q.clone().sub(last).multiplyScalar(60);if(w.length()>worst){worst=w.length();when=+(i/60%6).toFixed(2)}if(lv)rough+=w.distanceTo(lv)*60;if(lv)jerk=Math.max(jerk,w.distanceTo(lv)*60);lv=w}last=q;
   for(let j=3;j<9;j++){const t=d.b['tail'+j].getWorldPosition(v());deep=Math.max(deep,heightAt(t.x,t.z)-t.y)}}
  out.push({T,x,z,bind:x===40&&T===5?[1,2,3,4,5,6,7,8].map(n=>d.bind["tail"+n].toArray().map(v=>+v.toFixed(2))):0,speed:+worst.toFixed(1),at:when,rough:+(rough/1440).toFixed(1),accel:+jerk.toFixed(0),deep:+deep.toFixed(2)})}}return out});
for(const q of r)console.log(JSON.stringify(q));await o.close();
