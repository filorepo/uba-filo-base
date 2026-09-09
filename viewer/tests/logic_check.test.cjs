const {test} = require('node:test');
const assert = require('node:assert/strict');
const {check} = require('../static/logic_check.js');
test('modus ponens / tollens are valid', () => {
  assert.equal(check('P -> Q\nP','Q').valid, true);
  assert.equal(check('P → Q\n¬Q','¬P').valid, true);
});
test('affirming consequent produces a genuine counterexample', () => {
  assert.deepEqual(check('P -> Q\nQ','P'), {valid:false,counterexample:{P:false,Q:true}});
});
test('precedence, right-associated implication and constants', () => {
  assert.equal(check('', '(P -> Q -> R) <-> (P -> (Q -> R))').valid, true);
  assert.equal(check('', '(P | Q & R) <-> (P | (Q & R))').valid, true);
  assert.equal(check('⊥', 'P').valid, true);
  assert.equal(check('', '⊤').valid, true);
});
test('malformed, first-order and excessive input rejected', () => {
  for (const input of ['P Q', '(P', 'P)', 'P && Q', '∀x P(x)', 'globalThis.x=1', '']) assert.throws(() => check('', input));
  assert.throws(() => check('', 'A|B|C|D|E|F|G|H|I'));
  assert.throws(() => check('', '¬'.repeat(300) + 'P'));
});
