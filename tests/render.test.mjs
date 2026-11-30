import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const source=await fs.readFile(new URL('../dist/render/three-renderer.js',import.meta.url),'utf8');
const game=await fs.readFile(new URL('../dist/game.js',import.meta.url),'utf8');
test('game has no Canvas2D and uses renderer frame boundaries',()=>{assert(!/getContext\(['"]2d['"]\)/.test(game));assert(game.includes('ctx.beginFrame()'));assert(game.includes('ctx.endFrame()'));});
test('orthographic GPU batching, transforms, glyphs and color',()=>{const R=new Function(source.replace(/^import .*?;\n/gm,'').replaceAll('export class ','class ').replaceAll('export async function ','async function ')+'\nreturn ThreePixelRenderer;')();const p=Object.create(R.prototype);p.capacity=128;p.positions=new Float32Array(384);p.colors=new Float32Array(512);p.uvs=new Float32Array(256);p.worlds=new Float32Array(128);p.atlas={map:new Map([['nA',{x:40,y:42,advance:16}],['n?',{x:80,y:42,advance:12}]])};p.beginFrame();p.fillStyle='#ff804080';p.globalAlpha=.5;p.save();p.translate(10,20);p.scale(2,2);p.fillRect(1,2,3,4);p.restore();assert.equal(p.count,6);assert.deepEqual([...p.positions.slice(0,9)],[12,-24,0,18,-24,0,18,-32,0]);assert(Math.abs(p.colors[3]-.5*128/255)<1e-6);p.fillStyle='#fff';p.beginPath();p.moveTo(0,0);p.lineTo(5,0);p.lineTo(5,5);p.closePath();p.fill();assert.equal(p.count,9);const sprite=p.compileSprite([['#f00','#f00',null],[null,'#0f0',null]]);assert.equal(sprite.runs.length,2);p.drawImage(sprite,0,0,30,20);assert.equal(p.count,21);p.font='12px system-ui';assert.equal(p.measureText('AA').width,16);p.fillText('A',20,20);assert.equal(p.count,27);assert(p.uvs.slice(42,54).some(v=>v>0.02));});

test('impact pool bounded under bursts, cone direction, expiry and reusable buffers',async()=>{
 const psrc=await fs.readFile(new URL('../dist/render/impact-pool.js',import.meta.url),'utf8');
 const Pool=new Function(psrc.replace('export class ','class ')+'\nreturn ImpactPool;')();
 const p=new Pool(128),buffer=p.x;
 p.emit(100,100,0,{element:'agua',rank:3});
 assert(p.active>0);for(let i=0;i<p.capacity;i++)if(p.life[i]>0)assert(p.vx[i]>0);
 p.mark('dummy');assert.equal(p.flashAmount('dummy'),1);
 const light=p.lights[0].power;p.tick(.05);assert(p.lights[0].power<light);assert(p.flashAmount('dummy')<1);
 for(let i=0;i<1000;i++)p.emit(100,100,0,{element:'fuego',critical:true,rank:5});
 assert.equal(p.active,128);assert.equal(p.x,buffer);
 let count=0;p.draw({impactQuad(...args){assert(args.every(Number.isFinite));count++;}});assert.equal(count,128);
 for(let i=0;i<20;i++)p.tick(.05);
 assert.equal(p.active,0);assert.equal(p.flash.size,0);assert(p.lights.every(l=>l.power===0));
 p.emit(1,2,0,{gradient:['#ffffff','#00ffff','#0000ff','#000033']});p.clear();assert.equal(p.active,0);
});
