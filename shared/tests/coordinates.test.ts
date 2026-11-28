// The guard that was missing, and the one defect it let through.
//
// `coordinates.ts` shipped with a header warning that "a blank field must not
// read as a valid equator" — and then the listing form on BOTH surfaces asked
// `isValidLat(Number(lat))`, which cannot see a blank field at all. A manager
// who filled the form and never touched the map saved the business at 0,0.
//
// The first describe below is the regression: it fails against the old
// call-site expression and passes against `isLatInput`.
import { describe, it, expect } from 'vitest';
import { DEFAULT_MAP_CENTER, isValidLat, isValidLng, isLatInput, isLngInput, mapPoint } from '../src/coordinates.js';

describe('a blank field is not the equator', () => {
  it('rejects an empty string', () => {
    // The exact bug: Number('') is 0, and 0 passes every range check there is.
    expect(Number('')).toBe(0);
    expect(isValidLat(Number(''))).toBe(true); // ← what the form used to ask
    expect(isLatInput('')).toBe(false); // ← what it asks now
    expect(isLngInput('')).toBe(false);
  });

  it('rejects whitespace, which an empty check on the raw value would miss', () => {
    expect(isLatInput('   ')).toBe(false);
    expect(isLngInput('\t')).toBe(false);
  });

  it('still rejects text', () => {
    expect(isLatInput('abc')).toBe(false);
    expect(isLngInput('cero')).toBe(false);
  });
});

describe('a real coordinate still passes', () => {
  it('accepts El Salvador', () => {
    // El Tunco, roughly. A location the product actually carries.
    expect(isLatInput('13.4939')).toBe(true);
    expect(isLngInput('-89.3819')).toBe(true);
  });

  it('accepts a deliberate zero', () => {
    // 0,0 is a real place. Only ABSENCE is refused — someone who types the
    // digit is taken at their word, exactly as before.
    expect(isLatInput('0')).toBe(true);
    expect(isLngInput('0')).toBe(true);
  });

  it('holds the range at the poles and the antimeridian', () => {
    expect(isLatInput('90')).toBe(true);
    expect(isLatInput('90.1')).toBe(false);
    expect(isLngInput('-180')).toBe(true);
    expect(isLngInput('180.1')).toBe(false);
  });
});

describe('where the map opens (the new-business form showed the sea)', () => {
  it('a blank location opens on the default centre, NOT on 0,0 (the picker read an empty field as the equator)', () => {
    const p = mapPoint('', '');
    expect(p).toEqual({ ...DEFAULT_MAP_CENTER, own: false });
    expect(p.lat).not.toBe(0);
  });

  it('a half-filled location is not a location either', () => {
    expect(mapPoint('13.7', '').own).toBe(false);
    expect(mapPoint('', '-89.2').own).toBe(false);
    expect(mapPoint('   ', '   ').own).toBe(false);
  });

  it('text that is not a number falls back to the default centre', () => {
    expect(mapPoint('abc', 'def')).toMatchObject({ ...DEFAULT_MAP_CENTER, own: false });
  });

  it('a real location is used as it is — including a legitimate 0', () => {
    expect(mapPoint('13.4948', '-89.3829')).toEqual({ lat: 13.4948, lng: -89.3829, own: true });
    expect(mapPoint('0', '0').own).toBe(true); // typed on purpose, valid, and not ours to override
  });

  it('the default centre is Colonia Escalón: a valid point inside El Salvador', () => {
    expect(isValidLat(DEFAULT_MAP_CENTER.lat) && isValidLng(DEFAULT_MAP_CENTER.lng)).toBe(true);
    expect(DEFAULT_MAP_CENTER.lat).toBeGreaterThan(13.0);
    expect(DEFAULT_MAP_CENTER.lat).toBeLessThan(14.5);
    expect(DEFAULT_MAP_CENTER.lng).toBeGreaterThan(-90.2);
    expect(DEFAULT_MAP_CENTER.lng).toBeLessThan(-87.6);
  });
});
