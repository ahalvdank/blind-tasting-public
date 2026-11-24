import { scoreAromas } from './aroma';

const SANCERRE = ['grapefruit', 'lemon', 'grass', 'apple', 'flint', 'gooseberry', 'chalk'];
const RIOJA = ['dried-red-fruit', 'prune', 'vanilla', 'coconut', 'dill', 'clove', 'leather', 'cigar', 'mushroom', 'forest'];

test('six exact marks score 6', () => {
  expect(scoreAromas(SANCERRE.slice(0, 6), SANCERRE, 'white').points).toBe(6);
});
test('near-synonym earns the point (pomelo for grapefruit)', () => {
  const r = scoreAromas(['pomelo'], ['grapefruit', 'apple'], 'white');
  expect(r.marks).toEqual([{ descriptor: 'pomelo', outcome: 'similar' }]);
  expect(r.points).toBe(1);
});
test('an extra sibling in a matched group is neutral', () => {
  const r = scoreAromas(['lemon', 'lime'], ['lemon', 'apple'], 'white');
  expect(r.marks.map((m) => m.outcome)).toEqual(['exact', 'neutral']);
  expect(r.points).toBe(1);
});
test('same category but not a near-synonym is neutral (grapefruit on a lemon wine)', () => {
  const r = scoreAromas(['grapefruit'], ['lemon', 'apple'], 'white');
  expect(r.marks[0]!.outcome).toBe('neutral');
  expect(r.points).toBe(0);
});
test('a category the wine lacks is wrong and costs a full point, floored at 0', () => {
  expect(scoreAromas(['banana'], ['lemon', 'apple'], 'white').points).toBe(0);
  expect(scoreAromas(['lemon', 'apple', 'banana'], ['lemon', 'apple'], 'white').points).toBe(1);
});
test('penalty applies after the cap: 6 right + 2 wrong = 4; 8 right + 2 wrong = 4', () => {
  expect(scoreAromas([...SANCERRE.slice(0, 6), 'banana', 'rose'], SANCERRE, 'white').points).toBe(4);
  expect(scoreAromas([...RIOJA.slice(0, 8), 'lavender', 'blueberry'], RIOJA, 'red').points).toBe(4);
});
test('a wine with both grapefruit and lemon credits each', () => {
  expect(scoreAromas(['grapefruit', 'lemon'], ['grapefruit', 'lemon'], 'white').points).toBe(2);
  expect(scoreAromas(['pomelo', 'lime'], ['grapefruit', 'lemon'], 'white').points).toBe(2);
});
test('a scattershot answer scores 0', () => {
  const shotgun = ['banana', 'mango', 'rose', 'peony', 'honey', 'caramel', 'cinnamon', 'ginger', 'cucumber', 'tomato'];
  expect(scoreAromas(shotgun, SANCERRE, 'white').points).toBe(0);
});
test('duplicates are ignored and only the first 10 marks count', () => {
  expect(scoreAromas(['lemon', 'lemon'], ['lemon'], 'white').marks).toHaveLength(1);
  const eleven = [...SANCERRE, 'banana', 'mango', 'rose', 'peony'];
  expect(scoreAromas(eleven, SANCERRE, 'white').marks).toHaveLength(10);
});
test('no marks scores 0', () => expect(scoreAromas([], SANCERRE, 'white').points).toBe(0));
