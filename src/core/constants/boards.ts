/** The boards find_jobs.py can read, in the order of SOURCES in script/sources.py. A board added there is added here. */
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
