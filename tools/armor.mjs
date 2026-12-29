// Pictures of the armor: node tools/armor.mjs <prefix> [levels, 1234] [views: front back play run fight]   (STYLE=0..3 before it picks the way the fire is shown, FULL=1 holds it at its strongest)
import{start}from'./play.mjs';const STYLE=+(process.env.STYLE??0),[pre,lv='1234',...vs]=process.argv.slice(2);const o=await start(960,900);
await o.pg.addStyleTag({content:'body>*:not(#view){visibility:hidden!important}#view{visibility:visible!important}'});
await o.pg.evaluate(()=>{game.lock=()=>{};game.begin(0,0);game.locked=true;game.gap=1e9;const g=game;g.k.pos.set(30,0,20);g.realm.zone='field';g.realm.out=0;g.d.reset(80,80,0);g.sunYaw=Math.atan2(g.world.sun.position.x-g.world.sun.target.position.x,g.world.sun.position.z-g.world.sun.target.position.z)});
for(const l of lv){await o.pg.evaluate(([l,S])=>{const g=game;g.realm.forged.aura.style=S;g.realm.s.armor=+l;g.realm.s.sword=+l;g.realm.look()},[l,STYLE]);
 for(const v of vs.length?vs:['front','back']){await o.pg.evaluate(v=>{const g=game;g.keys.clear();g.k.vel.set(0,0,0);g.yaw=g.k.yaw=g.sunYaw+.7+(v==='front'?0:Math.PI*.8);if(v==='fight')0;if(v==='run'){g.keys.add('KeyW');g.keys.add('ShiftLeft')}},v);if(process.env.FULL)await o.pg.evaluate(()=>Object.defineProperty(game.realm.forged.aura,'fury',{configurable:true,get:()=>1,set(){}}));await o.run(v==='run'?1.6:1.4);if(v==='fight'){await o.pg.evaluate(()=>game.swing());await o.run(.42)}
  if(v==='front'||v==='back')await o.pg.evaluate(v=>{const g=game,c=g.cam,p=g.k.pos,a=g.k.yaw+(v==='front'?.45:Math.PI-.5);c.fov=34;c.updateProjectionMatrix();c.position.set(p.x+Math.sin(a)*4,p.y+1.5,p.z+Math.cos(a)*4);c.lookAt(p.x,p.y+1.05,p.z);c.updateMatrixWorld()},v);
  await o.shot(pre+l+'_'+v)}}
await o.close();
