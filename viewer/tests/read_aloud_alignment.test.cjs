const {test} = require('node:test');
const assert = require('node:assert/strict');
const A = require('../static/read_aloud_alignment.js');
const keys = text => A.tokens(text).map(w => w.key);

test('a recognition typo cannot jump to the same word in a later paragraph', () => {
  const source = keys('El Proemio y la diosa presentan la verdad. La opinión de los mortales no es la verdad.');
  const heard = keys('El Prohemio y la diosa presentan la verdad. La opinión de los mortales no es la verdad.');
  const map = A.align(heard, source);
  assert.equal(map[1], -1);
  assert.equal(map[2], 2);
  assert.equal(map[8], 8);
  assert.equal(map.at(-1), source.length - 1);
});

test('source edits preserve the surrounding anchors without relocating repeated text', () => {
  const source = keys('la verdad y la opinión. la verdad es estable. la opinión es variable.');
  const visible = keys('la verdad y la opinión. NUEVA NOTA la verdad es estable. la opinión es variable.');
  const map = A.align(source, visible);
  assert.equal(map[0], 0);
  assert.equal(map[5], 7);
  assert.equal(map.at(-1), visible.length - 1);
  for (let i = 1; i < map.length; i++) assert.ok(map[i] > map[i - 1]);
});

test('insertions and deletions in the middle recover the next contextual match', () => {
  const source = keys('uno dos tres cuatro cinco seis siete ocho nueve diez');
  const heard = keys('uno error extra tres cuatro cinco ocho nueve diez');
  const map = A.align(heard, source);
  assert.deepEqual(map, [0,-1,-1,2,3,4,7,8,9]);
});

test('timestamps support backwards seeks, gaps, invalid data and exact boundaries', () => {
  const words = A.timedTokens([{word:'uno',start:0,end:1},{word:'dos',start:3,end:4},
    {word:'bad',start:-1,end:2},{word:'bad',start:4,end:2}]);
  assert.equal(words.length, 2);
  assert.equal(A.atTime(words, 3.1), 1);
  assert.equal(A.atTime(words, .2), 0);
  assert.equal(A.atTime(words, 2), -1);
  assert.equal(A.atTime(words, 10), -1);
  assert.equal(A.atTime(words, -1), -1);
});

test('global seeks resolve both directions and the end across real segment durations', () => {
  const t = A.timeline([60,90,30],[50,50,50]);
  assert.equal(t.estimated, false);
  assert.deepEqual(A.locate(t, 60), {part:1,offset:0});
  assert.deepEqual(A.locate(t, 75), {part:1,offset:15});
  assert.deepEqual(A.locate(t, 45), {part:0,offset:45});
  assert.deepEqual(A.locate(t, 999), {part:2,offset:30});
  assert.equal(A.timeline([60,null],[50,50]).estimated, true);
});

test('a completely different document has no invented anchors', () => {
  assert.deepEqual(A.align(keys('uno dos tres'),keys('cuatro cinco seis')),[-1,-1,-1]);
});

test('long books align interior edits with bounded band memory', () => {
  const source = Array.from({length:15000}, (_,i) => `word${i}`);
  const edited = [...source];
  edited.splice(2, 1, 'changed');
  edited.splice(14000, 0, 'inserted');
  const map = A.align(source, edited);
  assert.equal(map[2], -1);
  assert.equal(map[13000], 13000);
  assert.equal(map[14001], 14002);
  assert.equal(map.at(-1), edited.length - 1);
});
