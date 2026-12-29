import { describe, expect, it } from 'vitest';
import { roleStatusSchema, roleStatusChangeSchema } from './index';

const validChange = {
  key: 'netguru|frontend nextjs react|senior',
  status: 'applied',
  note: 'sent',
};

describe('roleStatusChangeSchema', () => {
  it('accepts a change for a role key with a known status', () => {
    expect(roleStatusChangeSchema.safeParse(validChange).success).toBe(true);
    expect(roleStatusChangeSchema.safeParse({ ...validChange, status: null }).success).toBe(true);
    expect(
      roleStatusChangeSchema.safeParse({ ...validChange, status: 'not-interested' }).success,
    ).toBe(true);
    expect(
      roleStatusChangeSchema.safeParse({ key: 'epam|.net react|lead', status: 'saved' }).success,
    ).toBe(true);
  });

  it('accepts the key of a role whose title names C++ or C#', () => {
    expect(
      roleStatusChangeSchema.safeParse({ key: 'acme|c++ embedded engineer|', status: 'saved' })
        .success,
    ).toBe(true);
    expect(
      roleStatusChangeSchema.safeParse({ key: 'acme|c# engineer|senior', status: 'saved' }).success,
    ).toBe(true);
  });

  it('refuses a status outside the list', () => {
    expect(roleStatusChangeSchema.safeParse({ ...validChange, status: 'hired' }).success).toBe(
      false,
    );
  });

  it('accepts a change of the status alone or of the note alone, and refuses one of neither', () => {
    expect(roleStatusChangeSchema.safeParse({ key: validChange.key, status: null }).success).toBe(
      true,
    );
    expect(roleStatusChangeSchema.safeParse({ key: validChange.key, note: '' }).success).toBe(true);
    expect(roleStatusChangeSchema.safeParse({ key: validChange.key }).success).toBe(false);
  });

  it('refuses a key with characters roleKey() cannot produce', () => {
    expect(
      roleStatusChangeSchema.safeParse({ ...validChange, key: '../data/applications.json' })
        .success,
    ).toBe(false);
    expect(roleStatusChangeSchema.safeParse({ ...validChange, key: '' }).success).toBe(false);
    expect(roleStatusChangeSchema.safeParse({ ...validChange, key: 'a'.repeat(301) }).success).toBe(
      false,
    );
  });

  it('refuses a long note', () => {
    expect(
      roleStatusChangeSchema.safeParse({ ...validChange, note: 'a'.repeat(501) }).success,
    ).toBe(false);
    expect(roleStatusChangeSchema.safeParse({ ...validChange, note: 42 }).success).toBe(false);
  });
});

describe('roleStatusSchema', () => {
  it('reads an entry without a date, as written before statuses were dated', () => {
    const parsed = roleStatusSchema.parse({
      status: 'saved',
      note: '',
      updated: '2026-12-10T10:00:00.000Z',
    });

    expect(parsed.since).toBeUndefined();
  });

  it('reads a note kept without a status', () => {
    expect(
      roleStatusSchema.parse({
        status: null,
        note: 'call on Friday',
        updated: '2026-12-10T10:00:00.000Z',
      }).status,
    ).toBeNull();
  });
});
