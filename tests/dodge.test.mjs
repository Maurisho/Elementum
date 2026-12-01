import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const game=fs.readFileSync(new URL('../src/game.ts',import.meta.url),'utf8');
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
test('Shift during the hit queues exactly one roll after damage resolves',()=>{
  const simulate=new Function('press','dt',`
    const clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),keys={},fade={},player={faceX:1,faceY:0};
    let running=true,menu=null,spellMotion=null,rollCd=0,holdAtk=false,wpn='espada',attackCooldown=0;
    let hits=0,rolls=0,attackAnim={weapon:wpn,t:press,strike:.2,duration:.48,hit:press>=.2};
    const cancelAttack=()=>{attackAnim=null},sfx=()=>rolls++,resolveAttack=a=>{a.hit=true;hits++};
    ${section('  const dodge=','  const BIND=')}
    ${section('  function tickAttack(','  function spellReason(')}
    roll();for(let i=0;i<60&&!player.roll;i++)tickAttack(dt);
    return {hits,rolls,protected:dodgeInvulnerable()};
  `);
  for(const dt of [1/30,1/60,1/120]){
    assert.deepEqual(simulate(.18,dt),{hits:1,rolls:1,protected:true});
    assert.equal(simulate(.06,dt).hits,0);
    assert.equal(simulate(.33,dt).rolls,1);
  }
});
