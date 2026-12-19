import { RULE_SECTIONS, type RuleSection, type SectionId } from '@/core/schemas/ruleSections';

/** The rule section with this id. There is one for every SectionId, which the tests of ruleSections.ts check. */
export const ruleSectionOf = (id: SectionId): RuleSection => {
  const section = RULE_SECTIONS.find(({ id: sectionId }) => sectionId === id);
  if (section === undefined) throw new Error(`There is no rule section ${id}.`);
  return section;
};
