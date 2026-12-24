import{start}from'./play.mjs';const part=process.argv[2];const o=await start(1100,620);
await o.pg.evaluate(()=>{game.world.setQuality(.6);game.begin(0,0);game.locked=true;game.gap=1e9;game.calm=0;});await o.run(.3);
const place=(k,d,side=0)=>o.pg.evaluate(([k,d,side])=>{const g=game,f=g.fwd;const b=g.beasts.spawn(k,g.k.pos.x+f.x*d-f.z*side,g.k.pos.z+f.z*d+f.x*side);b.state='stalk';b.u.uDis.value=0;b.cool=99;b.yaw=g.yaw+1.8;return 1},[k,d,side]);
if(part=='a'){await place('wolf',4.5,-2.2);await place('stag',7,2.5);await place('bear',8,-5);await place('boar',4.2,2.2);await o.run(.35);await o.shot('b_group');
 await o.pg.evaluate(()=>{game.beasts.clear()});await place('wolf',1.9,.2);await o.pg.evaluate(()=>game.swing());await o.run(.42);await o.shot('b_hit1');await o.run(.62);await o.shot('b_hit2');console.log('kills',await o.pg.evaluate(()=>game.kills));}
if(part=='b'){for(const[k,st]of[['wolf','lunge'],['bear','wind'],['stag','charge'],['boar','wind']]){await o.pg.evaluate(()=>{game.beasts.clear();game.fx.p.length=0;game.hp=100});await place(k,st=='charge'?9:4.6,1.2);await o.pg.evaluate(st=>{const b=game.beasts.list[0];b.yaw=game.yaw+3.14;b.cool=0;b.state=st;b.t=0;b.dir={x:0,y:0,z:0};const V=game.k.pos.clone().sub(b.pos).normalize();b.dir=V},st);await o.run(st=='lunge'?.22:st=='charge'?.4:.38);await o.shot('c_'+k)}
 await o.pg.evaluate(()=>{game.toggleAir()});await place('wolf',25,9);await place('bear',40,-20);await o.run(4);await o.shot('c_world');}
await o.close();
