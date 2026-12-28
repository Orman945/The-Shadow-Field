// portraits of the dragon for people to look at: node tools/d6.mjs <prefix> [case ...]
import{start}from'./play.mjs';const[pre,...todo]=process.argv.slice(2);const o=await start(1600,900);
await o.pg.addStyleTag({content:'body>*:not(#view){visibility:hidden!important}#view{visibility:visible!important}'});
await o.pg.evaluate(()=>{game.begin(0,0);game.locked=true;game.gap=1e9;const g=game;g.sunYaw=Math.atan2(g.world.sun.position.x-g.world.sun.target.position.x,g.world.sun.position.z-g.world.sun.target.position.z);globalThis.home=g.d.pos.clone()});
const view=(n,a,dist,h,ty=1.3,fov=40,fwd=0)=>o.pg.evaluate(([a,dist,h,ty,fov,fwd])=>{const g=game,d=g.d,c=g.cam,A=d.yaw+a,sx=Math.sin(d.yaw)*fwd,sz=Math.cos(d.yaw)*fwd;c.fov=fov;c.updateProjectionMatrix();c.position.set(d.pos.x+sx+Math.sin(A)*dist,d.pos.y+h,d.pos.z+sz+Math.cos(A)*dist);c.lookAt(d.pos.x+sx,d.pos.y+ty,d.pos.z+sz);c.updateMatrixWorld()},[a,dist,h,ty,fov,fwd]).then(()=>o.shot(pre+n));
const away=()=>o.pg.evaluate(()=>{const g=game;g.k.pos.set(home.x-6,home.y,home.z-9)});
const face=(off=0)=>o.pg.evaluate(off=>{const g=game;g.d.yaw=g.d.ctl.yaw=g.yaw=g.sunYaw+off},off);
for(const t of todo){
 if(t==='stand'){await away();await face(.5);await o.run(1.2);await view('stand',.55,8.2,2.2,1.35,38,.2);}
 if(t==='head'){await away();await face(.5);await o.run(1.2);await view('head',.62,3.9,2.7,2.25,36,1.7)}
 if(t==='side'){await away();await face(1.35);await o.run(1.2);await view('side',1.35,9.5,2.0,1.25,40,-.7)}
 if(t==='ride'||t==='fire'||t==='hover'){await o.pg.evaluate(()=>{const p=game.ride.spot();game.k.pos.copy(p);game.ride.key()});await o.run(1.3);await face(t==='fire'?.9:.35);await o.pg.evaluate(()=>game.keys.add('Space'));await o.run(t==='hover'?1.12:1.9);
  if(t==='hover'){await view('hover0',-.42,10,2.6,1.7,44,0);await o.run(.2);await view('hover1',-.42,10,2.6,1.7,44,0);await o.run(.2);await view('hover2',-.42,10,2.6,1.7,44,0)}
  if(t==='fire'){await o.pg.evaluate(()=>{game.keys.clear();game.pitch=.25;game.ride.trigger=true});await o.run(1.1);await view('fire',1.0,12,3.0,1.6,46,2.5)}
  if(t==='ride'){await o.pg.evaluate(()=>{game.keys.clear();game.keys.add('KeyW')});await o.run(1.6);await o.pg.evaluate(()=>{game.cam.fov=game.fov;game.cam.updateProjectionMatrix();game.update(1/60)});await o.shot(pre+'ride')}}
}
await o.close();
