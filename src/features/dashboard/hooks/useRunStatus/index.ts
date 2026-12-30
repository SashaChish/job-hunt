import { useCallback, useEffect, useState } from 'react';
import { fetchRunStatus, requestRun } from '@/core/requests/runJob';
import { RUN_POLL_INTERVAL_MS } from '@/core/constants/limits';
import type { RunStatus } from '@/core/schemas/runSchema';
import { useAppStore } from '@/core/state';
import { runEndedNotice } from '@/features/dashboard/utils/runText';

const MAX_FAILED_POLLS = 3;
const START_ERROR_MESSAGE = 'The run could not be started. Try again.';
const LOST_SERVER_MESSAGE =
  'The dashboard could not reach its server to refresh the run. Reload this page.';

export interface RunEditor {
  status: RunStatus;
  isStarting: boolean;
  errorMessage: string;
  start: () => Promise<void>;
}

export const useRunStatus = (initialStatus: RunStatus): RunEditor => {
  const [status, setStatus] = useState<RunStatus>(initialStatus);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const showNotice = useAppStore((state) => state.showNotice);
  const dismissNotice = useAppStore((state) => state.dismissNotice);

  // It is the same function on every render, so the polling below does not start again each time and the snackbar can offer it.
  const start = useCallback(
    async function startRun(): Promise<void> {
      setIsStarting(true);
      setErrorMessage('');
      dismissNotice();
      try {
        const result = await requestRun();
        if (result.kind === 'started') {
          setStatus(result.status);
          const ended = runEndedNotice(result.status, () => void startRun());
          if (ended !== null) showNotice(ended);
        } else if (result.kind === 'conflict') {
          setErrorMessage('A run is already in progress.');
          // A run this page did not start, such as the scheduled one, is followed like its own.
          setStatus(await fetchRunStatus());
        } else setErrorMessage(result.message);
      } catch {
        try {
          const next = await fetchRunStatus();
          setStatus(next);
          if (next.state !== 'running') setErrorMessage(START_ERROR_MESSAGE);
        } catch {
          setErrorMessage(START_ERROR_MESSAGE);
        }
      } finally {
        setIsStarting(false);
      }
    },
    [dismissNotice, showNotice],
  );

  useEffect(() => {
    if (status.state !== 'running') return undefined;
    let isStopped = false;
    let failedPolls = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async (): Promise<void> => {
      try {
        const next = await fetchRunStatus();
        if (isStopped) return;
        failedPolls = 0;
        setStatus(next);
        if (next.state === 'running') timer = setTimeout(() => void poll(), RUN_POLL_INTERVAL_MS);
        else {
          const ended = runEndedNotice(next, start);
          if (ended !== null) showNotice(ended);
        }
      } catch {
        if (isStopped) return;
        failedPolls += 1;
        if (failedPolls < MAX_FAILED_POLLS)
          timer = setTimeout(() => void poll(), RUN_POLL_INTERVAL_MS);
        else setErrorMessage(LOST_SERVER_MESSAGE);
      }
    };
    timer = setTimeout(() => void poll(), RUN_POLL_INTERVAL_MS);
    return () => {
      isStopped = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [status.state, start, showNotice]);

  return { status, isStarting, errorMessage, start };
};
