import { useEffect, useState } from 'react';
import { fetchRunStatus, requestRun } from '@/core/api/runJob';
import { RUN_POLL_INTERVAL_MS } from '@/core/constants/limits';
import type { RunStatus } from '@/core/schemas/runSchema';

const MAX_FAILED_POLLS = 3;
const START_ERROR_MESSAGE = 'The run could not be started. Try again.';
const LOST_SERVER_MESSAGE = 'The dashboard could not reach its server to refresh the run. Reload this page.';

export interface RunEditor {
  status: RunStatus;
  isStarting: boolean;
  errorMessage: string;
  start: () => Promise<void>;
}

/** The latest runs, refreshed while a run is going on, and the way to start one. */
export const useRunStatus = (initialStatus: RunStatus): RunEditor => {
  const [status, setStatus] = useState<RunStatus>(initialStatus);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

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
      } catch {
        if (isStopped) return;
        failedPolls += 1;
        if (failedPolls < MAX_FAILED_POLLS) timer = setTimeout(() => void poll(), RUN_POLL_INTERVAL_MS);
        else setErrorMessage(LOST_SERVER_MESSAGE);
      }
    };
    timer = setTimeout(() => void poll(), RUN_POLL_INTERVAL_MS);
    return () => {
      isStopped = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [status.state]);

  const start = async (): Promise<void> => {
    setIsStarting(true);
    setErrorMessage('');
    try {
      const result = await requestRun();
      if (result.kind === 'started') setStatus(result.status);
      else if (result.kind === 'conflict') setErrorMessage('A run is already in progress.');
      else setErrorMessage(result.message);
    } catch {
      // A reload of the dev server can cut the request while the run goes on, so look once before calling it a failure.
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
  };

  return { status, isStarting, errorMessage, start };
};
