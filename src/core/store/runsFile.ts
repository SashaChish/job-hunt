import { existsSync, readFileSync } from 'node:fs';
import { scriptRunsSchema, type RunRecord } from '@/core/schemas/runSchema';
import { describeError } from '@/core/utils/errors';
import { scriptRunsPath } from './paths';

export interface RunsFile {
  /** Oldest first, as find_jobs.py writes them. Empty when the file cannot be read. */
  runs: RunRecord[];
  /** Null unless state/runs.json exists and is not in the expected shape. */
  problem: string | null;
}

export const readRunsFile = (file: string = scriptRunsPath): RunsFile => {
  if (!existsSync(file)) return { runs: [], problem: null };
  try {
    return { runs: scriptRunsSchema.parse(JSON.parse(readFileSync(file, 'utf8'))), problem: null };
  } catch (error) {
    return { runs: [], problem: `state/runs.json is not in the expected shape (${describeError(error)})` };
  }
};
