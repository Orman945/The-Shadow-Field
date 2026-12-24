import{start}from'./play.mjs';const o=await start(960,540);const errs=[];o.pg.on('pageerror',e=>errs.push(e.message));
await o.shot('d_menu');
const view=async(n,a,dist,h=1)=>{await o.pg.evaluate(([a,dist,h])=>{const g=game,d=g.d,c=g.cam,A=d.yaw+a;c.position.set(d.pos.x+Math.sin(A)*dist,d.pos.y+1.3+h,d.pos.z+Math.cos(A)*dist);c.lookAt(d.pos.x,d.pos.y+1.3,d.pos.z);c.updateMatrixWorld()},[a,dist,h]);await o.shot(n)};
await o.pg.evaluate(()=>{game.begin(0,0);game.locked=true;game.gap=1e9;const p=game.ride.spot();game.k.pos.copy(p)});
await o.run(.5);await view('d_stand',.9,8);
await o.pg.evaluate(()=>game.ride.key());await o.run(.5);await view('d_mount',1.2,6);await o.run(1.2);await view('d_seat',1.3,6.5);
await o.pg.evaluate(()=>game.keys.add('KeyW'));await o.run(1.5);await view('d_walk',1.57,8);
await o.pg.evaluate(()=>game.keys.add('Space'));await o.run(.95);await view('d_rise',1.0,11);await o.run(2.5);await view('d_fly1',.8,11);await o.shot('d_x');
console.log(await o.pg.evaluate(()=>JSON.stringify({h:game.d.h,sp:game.d.speed,vy:game.d.vy,fly:game.d.fly})),errs);await o.close();
