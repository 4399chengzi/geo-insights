import { useEffect, useSyncExternalStore } from 'react';

export interface DashboardProgressSnapshot {
  sessionId: number;
  ratio: number;
  active: boolean;
  pending: number;
  total: number;
}

type Listener = () => void;

const entries = new Map<string, boolean>();
const listeners = new Set<Listener>();

let sessionId = 0;
let ratio = 0;
let active = false;

const buildSnapshot = (): DashboardProgressSnapshot => {
  let pending = 0;
  entries.forEach((isPending: boolean) => {
    if (isPending) pending += 1;
  });
  return { sessionId, ratio, active, pending, total: entries.size };
};

let snapshot: DashboardProgressSnapshot = buildSnapshot();

const emit = (): void => {
  snapshot = buildSnapshot();
  listeners.forEach((listener: Listener) => listener());
};

const recompute = (): void => {
  let pending = 0;
  entries.forEach((isPending: boolean) => {
    if (isPending) pending += 1;
  });
  const total = entries.size;
  if (pending > 0) {
    if (!active) {
      sessionId += 1;
      ratio = 0;
      active = true;
    }
    const next = total > 0 ? (total - pending) / total : 0;
    if (next > ratio) ratio = next;
  } else if (active) {
    ratio = 1;
    active = false;
  }
  emit();
};

const register = (key: string, pending: boolean): void => {
  if (entries.get(key) === pending) return;
  entries.set(key, pending);
  recompute();
};

const unregister = (key: string): void => {
  if (!entries.delete(key)) return;
  recompute();
};

const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = (): DashboardProgressSnapshot => snapshot;

export const useDashboardProgress = (): DashboardProgressSnapshot =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

export const useQueryProgress = (key: string, pending: boolean): void => {
  useEffect(() => {
    register(key, pending);
  }, [key, pending]);
  useEffect(
    () => () => {
      unregister(key);
    },
    [key],
  );
};
