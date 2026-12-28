export const BOARD_NAMES = [
  'No Fluff Jobs',
  'JustJoin.it',
  'OnlyFrontendJobs',
  'SolidJobs',
  'Bulldogjob',
  'Pracuj.pl',
  'theprotocol.it',
  'Luxoft',
  'Greenhouse',
  'Lever',
  'Ashby',
] as const;

export type BoardName = (typeof BOARD_NAMES)[number];

export const CAREER_BOARD_KEYS = ['greenhouse', 'lever', 'ashby'] as const;

export type CareerBoardKey = (typeof CAREER_BOARD_KEYS)[number];
