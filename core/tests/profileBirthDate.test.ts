// Feature 026, US1 — the date of birth travels from the form to the profile row, and the legacy `age`
// column is never written by the form path (the database keeps it derived while a date exists — R3).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PROFILE_VERSION, isProfileComplete, profileFromRow, profilePatch } from '@svtrip/shared';
import { createFakeSupabase } from './fakeSupabase';

const fake = createFakeSupabase();
vi.mock('../src/supabase', () => ({ supabase: fake.client, auth: { currentUser: null } }));

const { saveProfileFields } = await import('../src/auth/userProfile');

const base = (over: Record<string, unknown> = {}) => ({
  id: 'u1',
  display_name: 'Viajero',
  email: 'u@x.com',
  persona: 'traveler',
  onboarding_complete: true,
  preferences: { language: 'es', vibes: [] },
  created_at: new Date(0).toISOString(),
  updated_at: new Date(0).toISOString(),
  ...over,
});
const stored = () => fake.tables.profiles.find((r) => r.id === 'u1')!;
const lastWrite = () => fake.writesTo('profiles').at(-1)!;

beforeEach(() => {
  fake.reset();
  fake.seed('profiles', [base()]);
});

describe('saveProfileFields carries the date of birth', () => {
  it('writes birth_date, and stamps profile_version like any form save', async () => {
    await saveProfileFields('u1', { firstName: 'Ana', lastName: 'López', birthDate: '1990-03-15' });
    expect(stored().birth_date).toBe('1990-03-15');
    expect(stored().profile_version).toBe(PROFILE_VERSION);
  });

  it('does NOT write `age`: the form path leaves that column to the database', async () => {
    await saveProfileFields('u1', { birthDate: '1990-03-15' });
    expect(lastWrite().values).not.toHaveProperty('age');
  });

  it('a partial save that has no date does not touch it (an existing date survives)', async () => {
    fake.seed('profiles', [base({ birth_date: '1990-03-15' })]);
    await saveProfileFields('u1', { firstName: 'Ana' });
    expect(lastWrite().values).not.toHaveProperty('birth_date');
    expect(stored().birth_date).toBe('1990-03-15');
  });
});

describe('the row mapping', () => {
  it('maps birth_date to birthDate and back', () => {
    const profile = profileFromRow(base({ birth_date: '1990-03-15', age: 36 }) as never);
    expect(profile.birthDate).toBe('1990-03-15');
    expect(profile.age).toBe(36); // legacy value still readable
    expect(profilePatch({ birthDate: '1990-03-15' })).toMatchObject({ birth_date: '1990-03-15' });
  });

  it('an account with no date reads as birthDate undefined, not null or ""', () => {
    expect(profileFromRow(base() as never).birthDate).toBeUndefined();
  });
});

describe('SC-002 by CONSEQUENCE: saving a date never changes who is gated', () => {
  it('an age-only stamped account is complete, and stays complete after a save that adds the date', async () => {
    fake.seed('profiles', [base({ first_name: 'Ana', last_name: 'López', gender: 'feminine', age: 34, country_code: 'SV', profile_version: PROFILE_VERSION })]);
    expect(isProfileComplete(profileFromRow(stored() as never))).toBe(true);
    await saveProfileFields('u1', { birthDate: '1990-03-15' });
    expect(isProfileComplete(profileFromRow(stored() as never))).toBe(true);
  });
});
