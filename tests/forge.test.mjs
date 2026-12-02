import test from 'node:test';
import assert from 'node:assert/strict';
import {ARMOR,ELEMENTS,equipmentStats,forgeRecipes,monsterTier,materialDrop,upgradeGold} from '../dist/forge.js';

test('zone-one loot intervals are mutually exclusive',()=>{
  const counts=[0,0,0,0];
  for(let i=0;i<10000;i++)counts[monsterTier((i+.5)/10000)]++;
  assert.deepEqual(counts,[9400,300,200,100]);
  assert.equal(monsterTier(.06),0);
  assert.equal(materialDrop(.14),null);
  assert.notEqual(materialDrop(0),'supreme');
});

test('the forge lists only recipes supported by staged ingredients',()=>{
  const weapons=['espada','arco'];
  assert.deepEqual(forgeRecipes(weapons,'',0,0,false),[]);
  assert.deepEqual(forgeRecipes(weapons,'agua',0,2,false).map(r=>r.weapon),['arco']);
  assert.deepEqual(forgeRecipes(weapons,'agua',2,0,false).map(r=>r.weapon),['espada']);
  const mixed=forgeRecipes(weapons,'aire',2,2,true);
  assert.equal(mixed.length,5);
  for(const recipe of mixed){
    assert.equal(recipe.tier,2);
    assert.equal(recipe.ingredients.supreme,1);
    if(recipe.weapon)assert.deepEqual(recipe.ingredients,{shard_aire:1,supreme:1});
    else assert.deepEqual(recipe.ingredients,{ingot:ARMOR[recipe.slot].iron,branch:2,supreme:1});
  }
});

test('upgrading preserves primary element and adds one line per tier',()=>{
  const random=()=>.4;
  let weapon={},armor={};
  const lines=stats=>Object.values(stats).reduce((n,value)=>n+(typeof value==='number'?1:Object.keys(value).length),0);
  for(let tier=1;tier<=5;tier++){
    const previous=weapon;
    weapon=equipmentStats('arma',tier,'tierra',weapon,random);
    armor=equipmentStats('torso',tier,null,armor,random);
    assert.ok(weapon.edmg.tierra>(previous.edmg?.tierra??0));
    assert.equal(lines(weapon),tier+1);
    assert.equal(lines(armor),tier);
    assert.ok(Object.keys(weapon.edmg).every(element=>ELEMENTS.includes(element)));
    assert.equal(Object.keys(weapon.edmg).length,tier<3?1:2);
  }
  assert.ok(upgradeGold.every((price,i)=>!i||price>upgradeGold[i-1]));
});

test('the smith consumes exact ingredients and upgrades equipped gear in place',async()=>{
  const {readFileSync}=await import('node:fs');
  const src=readFileSync(new URL('../dist/game.js',import.meta.url),'utf8');
  const fn=src.slice(src.indexOf('    function herrero()'),src.indexOf('    function tienda()'));
  assert.ok(fn.length>1000);
  const state=new Function('ARMOR','ELEMENTS','forgeRecipes','equipmentStats','upgradeGold',`
    const RANKS=['comun','poco_comun','raro','unico','legendario'];
    const RARITY=Object.fromEntries(RANKS.map(k=>[k,{n:k}]));
    const WEAPONS={espada:{n:'Espada',as:1,reach:60},arco:{n:'Arco',as:1,reach:100}};
    const ELEMS=Object.fromEntries(ELEMENTS.map(k=>[k,{n:k}]));
    const MATERIALS=Object.fromEntries(['ingot','branch','supreme',...ELEMENTS.map(e=>'shard_'+e)].map(k=>[k,{name:k}]));
    const equip={arma:{id:3,slot:'arma',name:'Espada',type:'espada',rarity:'comun',tier:1,forged:true,element:'agua',st:equipmentStats('arma',1,'agua')}};
    let bag=['branch','branch','ingot','shard_agua','supreme'].map(type=>({slot:'material',type}));
    let gold=500, menu=null, options, action, rendered;
    const elements={};const $=id=>elements[id]??={};
    const modal=(t,txt,opts,html)=>{options=opts;rendered=html};
    const sfx=()=>{},recalc=()=>{},resume=()=>{},tipHtml=()=>'',escHtml=text=>text;
    const weaponBaseDamage=()=>10;
    const GEAR=ARMOR, tips=new Map();
    const clickA=cb=>action=cb;
    const genItem=(slot,tier,rarity,type,element)=>({id:9,slot,tier,rarity,type,element});
    ${fn}
    herrero();
    return {get bag(){return bag},get gold(){return gold},get html(){return rendered},get options(){return options},equip,elements,action:(...args)=>action(...args)};
  `)(ARMOR,ELEMENTS,forgeRecipes,equipmentStats,upgradeGold);
  state.elements['forge-branch'].onchange({target:{value:'2'}});
  state.elements['forge-element'].onchange({target:{value:'agua'}});
  assert.match(state.html,/Arco de agua/);
  assert.doesNotMatch(state.html,/Espada de agua/);
  state.action('craft',0);
  assert.deepEqual(state.bag.map(it=>it.type),['ingot','supreme','arco']);
  assert.equal(state.gold,380);
  state.options.find(o=>o.l==='Mejorar').f();
  state.elements['forge-target'].onchange({target:{value:'equip:arma'}});
  state.options.find(o=>o.l==='Subir un tier').f();
  assert.equal(state.equip.arma.tier,2);
  assert.equal(state.equip.arma.element,'agua');
  assert.equal(state.gold,260);
  assert.deepEqual(state.bag.map(it=>it.type),['ingot','arco']);
  assert.ok(state.options.find(o=>o.l==='Subir un tier').off);
});
