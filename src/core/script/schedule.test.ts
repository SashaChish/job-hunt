import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SCHEDULE_TIME, SCHEDULE_LABEL } from '@/core/constants/schedule';
import { scriptPath, scriptRunLogPath } from '@/core/store/paths';
import { runCommand, type CommandResult, type CommandRunner } from './commands';
import { renderPlist, readSchedule, saveSchedule, type ScheduleContext } from './schedule';

const PLUTIL = '/usr/bin/plutil';
const LAUNCHCTL = '/bin/launchctl';
const PYTHON = '/opt/homebrew/bin/python3';

interface Call {
  command: string;
  args: readonly string[];
}

interface LaunchdAnswers {
  /** What `launchctl print` answers, once per call; the last answer repeats. */
  printStatuses?: number[];
  /** What `launchctl bootstrap` answers, once per call; the last answer repeats. */
  bootstrapStatuses?: number[];
  bootstrapMessage?: string;
}

/** A launchd and a plutil that answer from a script and remember what they were asked. */
const makeLaunchd = (answers: LaunchdAnswers = {}): { run: CommandRunner; calls: Call[] } => {
  const calls: Call[] = [];
  const printStatuses = [...(answers.printStatuses ?? [0])];
  const bootstrapStatuses = [...(answers.bootstrapStatuses ?? [0])];
  const next = (statuses: number[]): number => (statuses.length > 1 ? (statuses.shift() ?? 0) : (statuses[0] ?? 0));
  const answer = (status: number, failure: string): CommandResult => ({
    status,
    stdout: '',
    stderr: status === 0 ? '' : `${failure}\n`,
    message: status === 0 ? '' : failure,
  });
  return {
    calls,
    run: async (command, args) => {
      calls.push({ command, args });
      if (command === PLUTIL) {
        const file = args.at(-1) ?? '';
        return existsSync(file)
          ? { status: 0, stdout: JSON.stringify(plistAsJson(readFileSync(file, 'utf8'))), stderr: '', message: '' }
          : answer(1, `Could not read ${file}`);
      }
      if (args[0] === 'print') return answer(next(printStatuses), `Could not find service "${SCHEDULE_LABEL}" in domain for user gui: 501`);
      if (args[0] === 'bootstrap') return answer(next(bootstrapStatuses), answers.bootstrapMessage ?? 'Bootstrap failed');
      return answer(0, '');
    },
  };
};

/** What plutil prints for a property list written by renderPlist. */
const plistAsJson = (text: string): unknown => {
  const strings = [...text.matchAll(/<string>(.*?)<\/string>/g)].map((match) => match[1]);
  const integers = [...text.matchAll(/<integer>(\d+)<\/integer>/g)].map((match) => Number(match[1]));
  return {
    ProgramArguments: strings.slice(1, 3),
    WorkingDirectory: strings[3],
    StartCalendarInterval: { Hour: integers[0], Minute: integers[1] },
  };
};

describe('schedule', () => {
  let folder: string;
  let plistPath: string;

  const contextWith = (run: CommandRunner, uid: number | undefined): ScheduleContext => ({ run, plistPath, pythonPath: PYTHON, uid });
  const writeScheduleFile = (time: string, script = scriptPath): void => {
    mkdirSync(dirname(plistPath), { recursive: true });
    writeFileSync(
      plistPath,
      renderPlist({ pythonPath: PYTHON, scriptPath: script, workingDirectory: DASHBOARD_DIR, logPath: scriptRunLogPath }, time),
    );
  };

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'schedule-'));
    plistPath = join(folder, 'LaunchAgents', `${SCHEDULE_LABEL}.plist`);
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  describe('readSchedule', () => {
    it('is off while there is no schedule file, and asks macOS nothing', async () => {
      const launchd = makeLaunchd();
      expect(await readSchedule(contextWith(launchd.run, 501))).toEqual({ isEnabled: false, time: DEFAULT_SCHEDULE_TIME, isLoaded: false, problem: null });
      expect(launchd.calls).toEqual([]);
    });

    it('reads the time of a schedule macOS has loaded', async () => {
      writeScheduleFile('07:30');
      const launchd = makeLaunchd();

      expect(await readSchedule(contextWith(launchd.run, 501))).toEqual({ isEnabled: true, time: '07:30', isLoaded: true, problem: null });
      expect(launchd.calls).toEqual([
        { command: PLUTIL, args: ['-convert', 'json', '-o', '-', plistPath] },
        { command: LAUNCHCTL, args: ['print', `gui/501/${SCHEDULE_LABEL}`] },
      ]);
    });

    it('names a schedule that is on but that macOS is not running', async () => {
      writeScheduleFile('07:30');

      const { isLoaded, problem } = await readSchedule(contextWith(makeLaunchd({ printStatuses: [113] }).run, 501));

      expect(isLoaded).toBe(false);
      expect(problem).toBe('macOS is not running the schedule. Save it again to load it.');
    });

    it('names a schedule that starts the shortlist from another folder', async () => {
      writeScheduleFile('07:30', '/elsewhere/script/find_jobs.py');

      const { problem } = await readSchedule(contextWith(makeLaunchd().run, 501));

      expect(problem).toBe('The schedule starts the shortlist from another folder. Save it again to point it at this one.');
    });

    it('names a schedule file that cannot be read', async () => {
      mkdirSync(dirname(plistPath), { recursive: true });
      writeFileSync(plistPath, 'not a property list');

      const { isEnabled, time, problem } = await readSchedule(contextWith(makeLaunchd().run, 501));

      expect(isEnabled).toBe(true);
      expect(time).toBe(DEFAULT_SCHEDULE_TIME);
      expect(problem).toBe('The schedule file could not be read. Save the schedule again to write it anew.');
    });

    it('cannot tell whether the job is loaded where launchd has no domain', async () => {
      writeScheduleFile('07:30');
      const launchd = makeLaunchd();

      expect(await readSchedule(contextWith(launchd.run, undefined))).toEqual({
        isEnabled: true,
        time: '07:30',
        isLoaded: false,
        problem: 'launchd has no domain for this process, so the schedule cannot be managed from here.',
      });
      expect(launchd.calls.map(({ command }) => command)).toEqual([PLUTIL]);
    });
  });

  describe('saveSchedule', () => {
    it('switches the schedule on: writes the file, then replaces the job launchd holds', async () => {
      const launchd = makeLaunchd();

      expect(await saveSchedule({ isEnabled: true, time: '07:30' }, contextWith(launchd.run, 501))).toEqual({
        isEnabled: true,
        time: '07:30',
        isLoaded: true,
        problem: null,
      });
      expect(launchd.calls.map(({ command, args }) => [command, ...args])).toEqual([
        [LAUNCHCTL, 'bootout', `gui/501/${SCHEDULE_LABEL}`],
        [LAUNCHCTL, 'bootstrap', 'gui/501', plistPath],
        [PLUTIL, '-convert', 'json', '-o', '-', plistPath],
        [LAUNCHCTL, 'print', `gui/501/${SCHEDULE_LABEL}`],
      ]);
      const text = readFileSync(plistPath, 'utf8');
      expect(text).toContain(`<string>${SCHEDULE_LABEL}</string>`);
      expect(text).toContain(`<string>${PYTHON}</string>\n    <string>${scriptPath}</string>`);
      expect(text).toContain(`<key>WorkingDirectory</key>\n  <string>${DASHBOARD_DIR}</string>`);
      expect(text).toContain('<key>Hour</key>\n    <integer>7</integer>\n    <key>Minute</key>\n    <integer>30</integer>');
      expect(text).toContain('<key>RunAtLoad</key>\n  <false/>');
      expect(text).toContain(`<key>StandardErrorPath</key>\n  <string>${scriptRunLogPath}</string>`);
      expect(readdirSync(dirname(plistPath))).toEqual([`${SCHEDULE_LABEL}.plist`]);
    });

    it('keeps a time with a leading zero', async () => {
      await saveSchedule({ isEnabled: true, time: '09:05' }, contextWith(makeLaunchd().run, 501));

      expect(readFileSync(plistPath, 'utf8')).toContain('<integer>9</integer>\n    <key>Minute</key>\n    <integer>5</integer>');
      expect((await readSchedule(contextWith(makeLaunchd().run, 501))).time).toBe('09:05');
    });

    it('tries the bootstrap a second time when launchctl refuses it at once', async () => {
      const launchd = makeLaunchd({ bootstrapStatuses: [5, 0] });

      expect((await saveSchedule({ isEnabled: true, time: '07:30' }, contextWith(launchd.run, 501))).isLoaded).toBe(true);
      expect(launchd.calls.filter(({ args }) => args[0] === 'bootstrap')).toHaveLength(2);
    });

    it('keeps the schedule file and names the problem when macOS will not load the schedule', async () => {
      const launchd = makeLaunchd({ printStatuses: [113], bootstrapStatuses: [5, 5], bootstrapMessage: 'Bootstrap failed: 5: Input/output error' });

      const { isEnabled, isLoaded, problem } = await saveSchedule({ isEnabled: true, time: '07:30' }, contextWith(launchd.run, 501));

      expect(isEnabled).toBe(true);
      expect(isLoaded).toBe(false);
      expect(problem).toBe('macOS did not load the schedule: Bootstrap failed: 5: Input/output error');
      expect(existsSync(plistPath)).toBe(true);
    });

    it('switches the schedule off: removes the job and the file, and keeps the time', async () => {
      writeScheduleFile('07:30');
      const launchd = makeLaunchd();

      expect(await saveSchedule({ isEnabled: false, time: '18:15' }, contextWith(launchd.run, 501))).toEqual({
        isEnabled: false,
        time: '18:15',
        isLoaded: false,
        problem: null,
      });
      expect(launchd.calls).toEqual([{ command: LAUNCHCTL, args: ['bootout', `gui/501/${SCHEDULE_LABEL}`] }]);
      expect(existsSync(plistPath)).toBe(false);
    });

    it('writes the schedule file but asks launchd nothing where it has no domain', async () => {
      const launchd = makeLaunchd();

      const { isEnabled, problem } = await saveSchedule({ isEnabled: true, time: '07:30' }, contextWith(launchd.run, undefined));

      expect(isEnabled).toBe(true);
      expect(problem).toBe('launchd has no domain for this process, so the schedule cannot be managed from here.');
      expect(launchd.calls.map(({ command }) => command)).toEqual([PLUTIL]);
    });
  });

  describe('renderPlist', () => {
    it('escapes the characters XML gives a meaning', () => {
      const text = renderPlist(
        { pythonPath: '/a&b/python3', scriptPath: "/it's/<find_jobs>.py", workingDirectory: '/w', logPath: '/l' },
        '00:00',
      );
      expect(text).toContain('<string>/a&amp;b/python3</string>');
      expect(text).toContain("<string>/it&apos;s/&lt;find_jobs&gt;.py</string>");
    });

    it.skipIf(!existsSync(PLUTIL))('is a property list macOS accepts', async () => {
      const file = join(folder, 'test.plist');
      writeFileSync(file, renderPlist({ pythonPath: PYTHON, scriptPath, workingDirectory: DASHBOARD_DIR, logPath: scriptRunLogPath }, '07:30'));

      const lint = await runCommand(PLUTIL, ['-lint', file]);

      expect(lint, lint.message).toEqual({ status: 0, stdout: expect.stringContaining('OK'), stderr: '', message: '' });
    });
  });
});
