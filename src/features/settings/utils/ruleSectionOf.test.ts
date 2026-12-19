import { describe, expect, it } from 'vitest';
import { SECTION_IDS } from '@/core/schemas/ruleSections';
import { ruleSectionOf } from './ruleSectionOf';

describe('rule section lookup', () => {
  it('finds the section of every id, with the schema a save is checked with', () => {
    for (const id of SECTION_IDS) {
      const section = ruleSectionOf(id);
      expect(section.id).toBe(id);
      expect(typeof section.valuesSchema.safeParse).toBe('function');
    }
  });
});
