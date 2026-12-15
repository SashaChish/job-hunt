import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';
import { statusSince } from '@/core/domain/followUp';
import { applicationsSchema, type Application, type Applications, type StatusChange } from '@/core/schemas/applicationSchema';
import { describeError } from '@/core/utils/errors';
import { applicationsPath } from './paths';

export interface ApplicationsFile {
  applications: Applications;
  /** Null unless the file exists and is not in the expected shape. */
  problem: string | null;
}

const describeProblem = (error: unknown): string => `applications.json is not in the expected shape (${describeError(error)})`;

export const readApplicationsFile = (file: string = applicationsPath): ApplicationsFile => {
  if (!existsSync(file)) return { applications: {}, problem: null };
  try {
    const applications = applicationsSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
    return { applications, problem: null };
  } catch (error) {
    return { applications: {}, problem: describeProblem(error) };
  }
};

const writeApplications = (applications: Applications, file: string): void => {
  mkdirSync(dirname(file), { recursive: true });
  const temporaryFile = `${file}.tmp`;
  writeFileSync(temporaryFile, `${JSON.stringify(applications, null, 1)}\n`);
  renameSync(temporaryFile, file);
};

const truncateNote = (note: string): string => note.trim().slice(0, MAX_NOTE_LENGTH);

const readValidApplications = (file: string): Applications => {
  const { applications, problem } = readApplicationsFile(file);
  if (problem) throw new Error(problem);
  return applications;
};

const entryWithout = (applications: Applications, key: string): Applications =>
  Object.fromEntries(Object.entries(applications).filter(([name]) => name !== key));

/** Save one role's status and note. A cleared status with an empty note removes the entry. Throws when the file cannot be read. */
export const setApplication = ({ key, status, note }: StatusChange, file: string = applicationsPath): Application | null => {
  const stored = readValidApplications(file);
  const current = stored[key];
  const others = entryWithout(stored, key);
  const hasNote = note === undefined ? (current?.note ?? '') !== '' : truncateNote(note) !== '';
  if (status === null && !hasNote) {
    writeApplications(others, file);
    return null;
  }
  const now = new Date().toISOString();
  const statusChanged = status !== null && status !== current?.status;
  const application = {
    status: status ?? current?.status ?? 'saved',
    note: note === undefined ? (current?.note ?? '') : truncateNote(note),
    since: statusChanged || !current ? now : statusSince(current),
    updated: now,
  };
  writeApplications({ ...others, [key]: application }, file);
  return application;
};
