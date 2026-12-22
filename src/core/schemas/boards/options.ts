import type { FieldOption } from '@/core/schemas/ruleSections';

/**
 * What a board accepts in the category field of its search, as the board spells it. A picker offers these, so nobody
 * types the word of a board. plans/research/search-settings.md has the sources.
 */

/** No Fluff Jobs: the categories under IT. */
export const NOFLUFFJOBS_CATEGORIES: readonly FieldOption[] = [
  { value: 'backend', label: 'Backend' },
  { value: 'frontend', label: 'Frontend' },
  { value: 'fullstack', label: 'Full-stack' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'embedded', label: 'Embedded' },
  { value: 'testing', label: 'Testing' },
  { value: 'devops', label: 'DevOps' },
  { value: 'sys-administrator', label: 'System administrator' },
  { value: 'agile', label: 'Agile' },
  { value: 'ux', label: 'UX and UI' },
  { value: 'project-manager', label: 'Project manager' },
  { value: 'business-analyst', label: 'Business analyst' },
  { value: 'security', label: 'Security' },
  { value: 'data', label: 'Data' },
  { value: 'ai', label: 'AI' },
  { value: 'support', label: 'Support' },
  { value: 'architecture', label: 'Architecture' },
];

/** JustJoin.it: categories are technologies. javascript also covers the frontend and the Node.js roles. */
export const JUSTJOIN_CATEGORIES: readonly FieldOption[] = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'html', label: 'HTML' },
  { value: 'php', label: 'PHP' },
  { value: 'ruby', label: 'Ruby' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'net', label: '.NET' },
  { value: 'scala', label: 'Scala' },
  { value: 'c', label: 'C' },
  { value: 'go', label: 'Go' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'testing', label: 'Testing' },
  { value: 'devops', label: 'DevOps' },
  { value: 'admin', label: 'Administrator' },
  { value: 'security', label: 'Security' },
  { value: 'data', label: 'Data' },
  { value: 'analytics', label: 'Analytics' },
  { value: 'ai', label: 'AI' },
  { value: 'architecture', label: 'Architecture' },
  { value: 'erp', label: 'ERP' },
  { value: 'pm', label: 'Product and project' },
  { value: 'ux', label: 'UX and UI' },
  { value: 'game', label: 'Game dev' },
  { value: 'support', label: 'Support' },
];

/** solid.jobs: a kind of role. The technologies it lists narrow nothing, the skills rule does. */
export const SOLIDJOBS_CATEGORIES: readonly FieldOption[] = [
  { value: 'Developer', label: 'Developer' },
  { value: 'Administrator', label: 'Administrator' },
  { value: 'ItManager', label: 'IT manager' },
  { value: 'Tester', label: 'Tester' },
  { value: 'Analyst', label: 'Analyst' },
  { value: 'Architect', label: 'Architect' },
  { value: 'DataScience', label: 'Data science' },
  { value: 'DevOps', label: 'DevOps' },
  { value: 'Security', label: 'Security' },
  { value: 'Support', label: 'Support' },
  { value: 'UXUIDesigner', label: 'UX and UI designer' },
  { value: 'OtherIT', label: 'Other IT' },
];
