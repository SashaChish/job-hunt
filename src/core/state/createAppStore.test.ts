import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StateStorage } from 'zustand/middleware';
import { createAppStore } from './createAppStore';
import { SNACKBAR_DURATION_MS } from '@/core/constants/limits';

const NOW = 1_000_000;
const message = {
  kind: 'success',
  title: 'Saved',
  text: 'The next run uses these values.',
} as const;
const running = (expiresAt: number) => ({ message, isHeld: false, expiresAt });

const makeStorage = (): StateStorage => {
  const items = new Map<string, string>();
  return {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => {
      items.set(name, value);
    },
    removeItem: (name) => {
      items.delete(name);
    },
  };
};

const storedNotice = (storage: StateStorage): unknown => {
  const raw = storage.getItem('snackbarNotice');
  if (typeof raw !== 'string') throw new Error('The notice was not kept.');
  return (JSON.parse(raw) as { state: { notice: unknown } }).state.notice;
};

describe('the app store with a snackbar slice', () => {
  afterEach(() => vi.useRealTimers());

  it('shows a notice and ends it by itself when its time is over', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const store = createAppStore(makeStorage);

    store.getState().showNotice(message);
    expect(store.getState().notice).toEqual(running(NOW + SNACKBAR_DURATION_MS));

    vi.advanceTimersByTime(SNACKBAR_DURATION_MS - 1);
    expect(store.getState().notice).toEqual(running(NOW + SNACKBAR_DURATION_MS));
    vi.advanceTimersByTime(1);
    expect(store.getState().notice).toBeNull();
  });

  it('holds a notice for as long as it is held, then counts on from the time it still had', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const store = createAppStore(makeStorage);
    store.getState().showNotice(message);

    vi.setSystemTime(NOW + 1000);
    store.getState().holdNotice();
    store.getState().holdNotice();
    expect(store.getState().notice).toEqual({
      message,
      isHeld: true,
      remainingMs: SNACKBAR_DURATION_MS - 1000,
    });

    vi.advanceTimersByTime(5000);
    expect(store.getState().notice?.isHeld).toBe(true);

    store.getState().resumeNotice();
    expect(store.getState().notice).toEqual(
      running(NOW + 1000 + 5000 + SNACKBAR_DURATION_MS - 1000),
    );
    vi.advanceTimersByTime(SNACKBAR_DURATION_MS - 1000 - 1);
    expect(store.getState().notice).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(store.getState().notice).toBeNull();
  });

  it('leaves a notice alone when nothing holds it or it is not held', () => {
    vi.useFakeTimers();
    const store = createAppStore(makeStorage);
    store.getState().holdNotice();
    store.getState().resumeNotice();
    expect(store.getState().notice).toBeNull();

    store.getState().showNotice(message);
    store.getState().resumeNotice();
    expect(store.getState().notice).not.toBeNull();
  });

  it('hands a notice to the page that follows, with the time it had left, and ends it there', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const storage = makeStorage();
    createAppStore(() => storage)
      .getState()
      .showNotice(message);

    vi.setSystemTime(NOW + 1000);
    const nextPage = createAppStore(() => storage);
    expect(nextPage.getState().notice).toEqual(running(NOW + SNACKBAR_DURATION_MS));

    vi.advanceTimersByTime(SNACKBAR_DURATION_MS - 1000);
    expect(nextPage.getState().notice).toBeNull();
    expect(storedNotice(storage)).toBeNull();
  });

  it('lets a notice that was held count on from the time it still had', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const storage = makeStorage();
    const page = createAppStore(() => storage);
    page.getState().showNotice(message);
    vi.setSystemTime(NOW + 1000);
    page.getState().holdNotice();
    expect(storedNotice(storage)).toEqual({
      isHeld: true,
      message,
      remainingMs: SNACKBAR_DURATION_MS - 1000,
    });

    vi.setSystemTime(NOW + 4000);
    const nextPage = createAppStore(() => storage);
    expect(nextPage.getState().notice).toEqual(running(NOW + 4000 + SNACKBAR_DURATION_MS - 1000));
  });

  it('keeps an action that links to a page and drops one that the page left behind ran', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const storage = makeStorage();
    const page = createAppStore(() => storage);
    page
      .getState()
      .showNotice({ ...message, action: { label: 'Run again', onSelect: (): void => undefined } });
    expect(storedNotice(storage)).toEqual({
      isHeld: false,
      message,
      expiresAt: NOW + SNACKBAR_DURATION_MS,
    });

    page.getState().showNotice({ ...message, action: { label: 'See Inbox', href: '/' } });
    const link = { label: 'See Inbox', href: '/' };
    expect(createAppStore(() => storage).getState().notice).toEqual({
      message: { ...message, action: link },
      isHeld: false,
      expiresAt: NOW + SNACKBAR_DURATION_MS,
    });
  });

  it('gives no notice for a record that is over or damaged', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const storage = makeStorage();
    const write = (notice: unknown) =>
      storage.setItem('snackbarNotice', JSON.stringify({ state: { notice }, version: 0 }));

    write({ isHeld: false, message, expiresAt: NOW });
    expect(createAppStore(() => storage).getState().notice).toBeNull();
    write({ isHeld: true, message, remainingMs: 0 });
    expect(createAppStore(() => storage).getState().notice).toBeNull();
    write({ isHeld: false, message: { ...message, kind: 'fatal' }, expiresAt: NOW + 10 });
    expect(createAppStore(() => storage).getState().notice).toBeNull();
    storage.setItem('snackbarNotice', '{broken');
    expect(createAppStore(() => storage).getState().notice).toBeNull();
  });

  it('ends a notice when it is dismissed', () => {
    vi.useFakeTimers();
    const storage = makeStorage();
    const store = createAppStore(() => storage);
    store.getState().showNotice(message);
    store.getState().dismissNotice();

    expect(store.getState().notice).toBeNull();
    expect(storedNotice(storage)).toBeNull();
    vi.runAllTimers();
    expect(store.getState().notice).toBeNull();
  });
});
