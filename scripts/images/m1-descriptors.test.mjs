import test from 'node:test';
import assert from 'node:assert/strict';
import { m1Descriptors, onlyArg, selectRows } from './m1-descriptors.mjs';

test('M1 photo list includes wine aromas, dried forms, and generic cluster members once', () => {
  const rows = m1Descriptors();
  const ids = rows.map((row) => row.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['grapefruit', 'lemon', 'red-cherry', 'dried-red-fruit', 'baked-red-fruit', 'prune', 'lime', 'raspberry'])
    assert.ok(ids.includes(id), id);
  assert.equal(rows.find((row) => row.id === 'flint')?.term, 'flint stone');
});

test('fault aromas need photos too, since any round can draw a fault', () => {
  const ids = m1Descriptors().map((row) => row.id);
  for (const id of ['wet-cardboard', 'wet-dog', 'band-aid', 'horse', 'sweaty-saddle', 'vinegar', 'bruised-apple', 'stewed-fruit'])
    assert.ok(ids.includes(id), id);
});

test('--only narrows a run to named descriptors and rejects unknown ones', () => {
  assert.equal(onlyArg(['node', 'x.mjs']), undefined);
  assert.deepEqual([...onlyArg(['node', 'x.mjs', '--only=horse,vinegar'])], ['horse', 'vinegar']);
  const rows = m1Descriptors();
  assert.deepEqual(selectRows(rows, new Set(['vinegar', 'horse'])).map((row) => row.id), ['horse', 'vinegar']);
  assert.equal(selectRows(rows, undefined), rows);
  assert.throws(() => selectRows(rows, new Set(['unicorn'])), /unicorn/);
});
