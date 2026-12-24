import{start}from'./play.mjs';const o=await start();console.log('menu');await o.shot('g_menu');
await o.pg.evaluate(()=>{game.begin(3,0);game.locked=true});await o.run(5.6);await o.shot('g_fight0');
console.log(await o.pg.evaluate(()=>JSON.stringify(game.beasts.list.map(b=>[b.kind,b.state,+b.pos.distanceTo(game.k.pos).toFixed(1)]))));
await o.run(1.8);await o.shot('g_fight1');
await o.close();
