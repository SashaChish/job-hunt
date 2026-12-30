import type { Day } from '@/core/schemas/daySchema';

export const daySummary = (day: Day): string[] => {
  const listsTitleRuleDrops = day.rejected.some(({ stage }) => stage !== undefined);
  return [
    day.first_run ? 'First run: all currently open matches.' : null,
    `${day.checked} new postings checked.`,
    day.other_titles > 0 && !listsTitleRuleDrops
      ? `Another ${day.other_titles} roles with other titles were ignored.`
      : null,
  ].filter((sentence) => sentence !== null);
};
