import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import { DEFAULT_SCHEDULE_TIME, SCHEDULE_LABEL } from '@/core/constants/schedule';
import type { ScheduleChange, ScheduleState } from '@/core/schemas/runSchema';
import { schedulePlistPath, scriptPath, scriptRunLogPath } from '@/core/store/paths';
import { resolvePythonPath, runCommand, type CommandResult, type CommandRunner } from './commands';

const LAUNCHCTL = '/bin/launchctl';
const PLUTIL = '/usr/bin/plutil';
/** launchd can refuse a bootstrap that follows a bootout at once. */
const BOOTSTRAP_RETRY_DELAY_MS = 500;

const XML_ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&apos;' };

const plistSchema = z.object({
  ProgramArguments: z.array(z.string()),
  WorkingDirectory: z.string(),
  StartCalendarInterval: z.object({ Hour: z.number().int(), Minute: z.number().int() }),
});

export interface ScheduleProgram {
  readonly pythonPath: string;
  readonly scriptPath: string;
  readonly workingDirectory: string;
  readonly logPath: string;
}

/** What the schedule works with. Every part can be replaced, so the tests use a temporary folder and a fake launchctl. */
export interface ScheduleContext {
  readonly run: CommandRunner;
  readonly plistPath: string;
  readonly pythonPath: string;
  /** The user launchd runs the job for; undefined where launchd has no domain for this process, and the job cannot be managed. */
  readonly uid: number | undefined;
}

const defaultScheduleContext = (): ScheduleContext => ({
  run: runCommand,
  plistPath: schedulePlistPath,
  pythonPath: resolvePythonPath(),
  uid: process.getuid?.(),
});

const escapeXml = (text: string): string => text.replace(/[<>&']/g, (character) => XML_ENTITIES[character]);

const toTime = ({ Hour, Minute }: { Hour: number; Minute: number }): string =>
  `${String(Hour).padStart(2, '0')}:${String(Minute).padStart(2, '0')}`;

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const wait = (delayMs: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });

const serviceDomain = (uid: number): string => `gui/${uid}`;
const serviceTarget = (uid: number): string => `${serviceDomain(uid)}/${SCHEDULE_LABEL}`;

export const renderPlist = (program: ScheduleProgram, time: string): string => {
  const [hour, minute] = time.split(':').map(Number);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${SCHEDULE_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${escapeXml(program.pythonPath)}</string>
    <string>${escapeXml(program.scriptPath)}</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${escapeXml(program.workingDirectory)}</string>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>${hour}</integer>
    <key>Minute</key>
    <integer>${minute}</integer>
  </dict>
  <key>RunAtLoad</key>
  <false/>
  <key>StandardOutPath</key>
  <string>${escapeXml(program.logPath)}</string>
  <key>StandardErrorPath</key>
  <string>${escapeXml(program.logPath)}</string>
</dict>
</plist>
`;
};

const readPlist = async (context: ScheduleContext): Promise<{ time: string; isCurrent: boolean } | null> => {
  const result = await context.run(PLUTIL, ['-convert', 'json', '-o', '-', context.plistPath]);
  const parsed = result.status === 0 ? plistSchema.safeParse(parseJson(result.stdout)) : null;
  if (!parsed?.success) return null;
  return {
    time: toTime(parsed.data.StartCalendarInterval),
    isCurrent: parsed.data.ProgramArguments[1] === scriptPath && parsed.data.WorkingDirectory === DASHBOARD_DIR,
  };
};

const writePlist = (context: ScheduleContext, time: string): void => {
  mkdirSync(dirname(scriptRunLogPath), { recursive: true });
  mkdirSync(dirname(context.plistPath), { recursive: true });
  const temporary = `${context.plistPath}.tmp`;
  writeFileSync(temporary, renderPlist({ pythonPath: context.pythonPath, scriptPath, workingDirectory: DASHBOARD_DIR, logPath: scriptRunLogPath }, time));
  renameSync(temporary, context.plistPath);
};

/** The schedule as macOS holds it: the file in ~/Library/LaunchAgents, and whether launchd has it loaded. */
export const readSchedule = async (context: ScheduleContext = defaultScheduleContext()): Promise<ScheduleState> => {
  if (!existsSync(context.plistPath)) return { isEnabled: false, time: DEFAULT_SCHEDULE_TIME, isLoaded: false, problem: null };
  const stored = await readPlist(context);
  if (stored === null) {
    return { isEnabled: true, time: DEFAULT_SCHEDULE_TIME, isLoaded: false, problem: 'The schedule file could not be read. Save the schedule again to write it anew.' };
  }
  if (context.uid === undefined) {
    return { isEnabled: true, time: stored.time, isLoaded: false, problem: 'launchd has no domain for this process, so the schedule cannot be managed from here.' };
  }
  const isLoaded = (await context.run(LAUNCHCTL, ['print', serviceTarget(context.uid)])).status === 0;
  if (!isLoaded) return { isEnabled: true, time: stored.time, isLoaded, problem: 'macOS is not running the schedule. Save it again to load it.' };
  if (!stored.isCurrent) {
    return { isEnabled: true, time: stored.time, isLoaded, problem: 'The schedule starts the shortlist from another folder. Save it again to point it at this one.' };
  }
  return { isEnabled: true, time: stored.time, isLoaded, problem: null };
};

const bootstrap = async (context: ScheduleContext, uid: number): Promise<CommandResult> => {
  const first = await context.run(LAUNCHCTL, ['bootstrap', serviceDomain(uid), context.plistPath]);
  if (first.status === 0) return first;
  await wait(BOOTSTRAP_RETRY_DELAY_MS);
  return context.run(LAUNCHCTL, ['bootstrap', serviceDomain(uid), context.plistPath]);
};

/** Switches the daily run on or off, or moves it to another time, and says how macOS holds it afterwards. */
export const saveSchedule = async (change: ScheduleChange, context: ScheduleContext = defaultScheduleContext()): Promise<ScheduleState> => {
  if (!change.isEnabled) {
    if (context.uid !== undefined) await context.run(LAUNCHCTL, ['bootout', serviceTarget(context.uid)]);
    rmSync(context.plistPath, { force: true });
    return { isEnabled: false, time: change.time, isLoaded: false, problem: null };
  }
  writePlist(context, change.time);
  if (context.uid === undefined) return readSchedule(context);
  await context.run(LAUNCHCTL, ['bootout', serviceTarget(context.uid)]);
  const loaded = await bootstrap(context, context.uid);
  if (loaded.status !== 0) {
    return { isEnabled: true, time: change.time, isLoaded: false, problem: `macOS did not load the schedule: ${loaded.message}` };
  }
  return readSchedule(context);
};
