import test from 'node:test';
import assert from 'node:assert/strict';
import {generateTerrain,connected,jumpTarget,clearAt,CELL,LEFT,TOP,COLS} from '../dist/room-terrain.js';
test('entry stays clear and 1000 layouts have connected doors and solid prop locations',()=>{
  const entry=generateTerrain(1,true);
  assert.equal(entry.holes.size+entry.props.length,0);
  for(let seed=0;seed<1000;seed++){
    const layout=generateTerrain(seed*65699);
    assert.ok(connected(layout.holes));
    assert.ok(layout.holes.size>=4&&layout.holes.size<=8);
    for(const id of layout.holes)assert.ok(Math.abs(id%COLS-8)>1&&Math.abs(Math.floor(id/COLS)-4)>1);
    for(const p of layout.props)assert.ok(clearAt(layout,p.x,p.y));
  }
});
test('Shift crosses one axial gap and rejects two gaps, unsafe edges and diagonals',()=>{
  const x=LEFT+2.5*CELL,y=TOP+2.5*CELL,id=2*COLS+3,layout={holes:new Set([id])};
  assert.equal(jumpTarget(layout,x,y,1,0).tx,x+2*CELL);
  assert.equal(jumpTarget(layout,x,y,.707,.707),null);
  assert.equal(jumpTarget(layout,x,y+22,1,0),null);
  layout.holes.add(id+1);
  assert.equal(jumpTarget(layout,x,y,1,0),null);
});
