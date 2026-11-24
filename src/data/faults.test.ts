import { categoryById } from './taxonomy';
import { FAULT_RATE, FAULTS, fault, faultAromas, faultsFor } from './faults';
import { WINES, wineProfile } from './wines';

const ids = (id: string) => faultsFor(wineProfile(id)).map((f) => f.id);

test('every fault is a category in the Faults family, with aromas on at least one list', () => {
  expect(FAULTS.map((f) => f.id)).toEqual(['cork-taint', 'brett', 'volatile-acidity', 'oxidized', 'cooked']);
  for (const f of FAULTS) {
    expect(categoryById(f.id).family).toBe('faults');
    expect(faultAromas(f.id, 'white').length + faultAromas(f.id, 'red').length, f.id).toBeGreaterThan(0);
  }
});

test('each fault carries the spec §9.4 descriptors', () => {
  expect(faultAromas('cork-taint', 'white')).toEqual(['wet-cardboard', 'wet-dog']);
  expect(faultAromas('brett', 'red')).toEqual(['band-aid', 'horse', 'sweaty-saddle']);
  expect(faultAromas('volatile-acidity', 'red')).toEqual(['vinegar']);
  expect(faultAromas('oxidized', 'white')).toEqual(['bruised-apple']);
  expect(faultAromas('cooked', 'red')).toEqual(['stewed-fruit']);
});

test('brett is for reds only', () => {
  expect(faultAromas('brett', 'white')).toEqual([]);
  expect(ids('sancerre')).not.toContain('brett');
  expect(ids('champagne-nv')).not.toContain('brett');
});

test('only oxidation moves the color', () => {
  expect(FAULTS.filter((f) => f.hueShift !== undefined).map((f) => f.id)).toEqual(['oxidized']);
  expect(fault('oxidized').hueShift).toBeGreaterThan(0);
});

test('a fault is never applied where it is the style (allow lists confirmed by Andrew, 2026-09-29)', () => {
  expect(ids('sancerre')).toEqual(['cork-taint', 'volatile-acidity', 'oxidized', 'cooked']);
  expect(ids('champagne-nv')).toEqual(['cork-taint', 'volatile-acidity', 'oxidized', 'cooked']);
  // Oxidative development is part of a traditional Gran Reserva.
  expect(ids('rioja-gran-reserva')).toEqual(['cork-taint', 'brett', 'volatile-acidity', 'cooked']);
  // Tawny is oxidative and baked by design, and fortification stops brett.
  expect(ids('tawny-10')).toEqual(['cork-taint', 'volatile-acidity']);
});

test('every allow-list entry names a real fault that fits the wine', () => {
  for (const w of WINES) for (const id of w.faultsAllowed ?? []) {
    expect(() => fault(id), `${w.id}: ${id}`).not.toThrow();
    expect(faultsFor(w).map((f) => f.id), `${w.id}: ${id}`).toContain(id);
  }
});

test('the testing fault rate is the spec value', () => {
  expect(FAULT_RATE).toBe(0.08);
});

test('an unknown fault id throws', () => {
  expect(() => fault('corked')).toThrow(/unknown fault/);
});
