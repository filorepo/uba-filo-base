const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../static/audio_recall.js');
test('three complete paragraphs, not three audio parts',()=>{
  const p=R.paragraphs({parts_text:['Uno dos.\n\nTres cuatro.\n\nCinco seis.\n\nSiete.'],paragraphs:[{start:0,end:8},{start:9,end:21},{start:22,end:33},{start:34,end:40}]});
  assert.equal(p.length,4);const w=new R.Window(p);w.enter(0,0);
  w.sample(0,5);assert.equal(w.boundary(0),null);
  w.sample(0,10);assert.equal(w.boundary(1),null);
  w.sample(0,15);assert.deepEqual(w.boundary(2),{start:0,end:2});
  assert.equal(w.boundary(2),null);
});
test('five minutes waits for a boundary; pausing adds no time',()=>{
  const w=new R.Window([{index:0,startWord:0},{index:1,startWord:1000}],3,300);
  w.enter(0,0);w.sample(0,299);assert.equal(w.boundary(0),null);
  w.sample(0,299);assert.equal(w.elapsed,299);
  w.sample(0,330);assert.deepEqual(w.boundary(1),{start:0,end:1});
});
test('seek discards the previous window and excludes the partly heard paragraph',()=>{
  const w=new R.Window([{index:0,startWord:0},{index:1,startWord:20},{index:2,startWord:40},{index:3,startWord:60}]);
  w.sample(0,50);w.boundary(0);w.reset(25);
  assert.equal(w.start,2);assert.equal(w.elapsed,0);assert.equal(w.boundary(1),null);
  assert.deepEqual(w.boundary(3,true),{start:2,end:3});
});
test('paragraph spanning parts is not cut at the internal chunk boundary',()=>{
  const p=R.paragraphs({parts_text:['Uno dos','tres cuatro.'],paragraphs:[{start:0,end:20}]});
  assert.equal(p[0].part,1);
  assert.deepEqual(R.edges(p,[{expected:1,end:4}],0,1,5),[]);
  assert.equal(R.edges(p,[],1,3,8)[0].time,8);
});
test('missing timestamp does not invent proportional pause points',()=>{
  assert.deepEqual(R.edges([{index:0,part:0,endWord:7}],[],0,10,20),[]);
});
