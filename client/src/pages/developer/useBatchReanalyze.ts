import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  GeoAnalyzeStatusResponse,
  GeoBatchReanalyzeItem,
  GeoBatchReanalyzeResponse,
} from '@shared/api.interface';
import { getApiErrorMessage } from './api';
import { fetchAnalyzeStatus, startBatchReanalyze } from './batch-api';

export type BatchRowStage = 'skipped' | 'queued' | 'running' | 'done' | 'failed';

export interface BatchRow {
  item: GeoBatchReanalyzeItem;
  status: GeoAnalyzeStatusResponse | null;
  stage: BatchRowStage;
}

const POLL_INTERVAL_MS = 3000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function deriveStage(
  item: GeoBatchReanalyzeItem,
  status: GeoAnalyzeStatusResponse,
  baseline: string | null,
): BatchRowStage {
  if (item.skipped) return 'skipped';
  if (status.taskStatus === 'running') return 'running';
  if (status.error) return 'failed';
  if (status.generatedAt && status.generatedAt !== baseline) return 'done';
  return 'queued';
}

async function loadBaseline(
  result: GeoBatchReanalyzeResponse,
): Promise<Map<string, string | null>> {
  const targets: GeoBatchReanalyzeItem[] = result.items.filter(
    (item: GeoBatchReanalyzeItem) => item.window !== null,
  );
  const entries = await Promise.all(
    targets.map(async (item: GeoBatchReanalyzeItem) => {
      const window = item.window;
      if (!window) return null;
      try {
        const status = await fetchAnalyzeStatus(item.category, window);
        return [item.category, status.generatedAt] as const;
      } catch {
        return [item.category, null] as const;
      }
    }),
  );
  const map = new Map<string, string | null>();
  entries.forEach((entry) => {
    if (entry) map.set(entry[0], entry[1]);
  });
  return map;
}

export function useBatchReanalyze() {
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const rowsRef = useRef<BatchRow[]>([]);
  const baselineRef = useRef<Map<string, string | null>>(new Map());

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const isRunning = rows.some(
    (row: BatchRow) => row.stage === 'queued' || row.stage === 'running',
  );

  const submit = useCallback(
    async (categories: string[], startDate: string, endDate: string) => {
      if (!categories.length) return;
      setSubmitting(true);
      setError(null);
      setMessage('');
      setRows([]);
      try {
        const result = await startBatchReanalyze({
          categories,
          ...(startDate && endDate ? { startDate, endDate } : {}),
        });
        baselineRef.current = await loadBaseline(result);
        setMessage(result.message);
        setRows(
          result.items.map((item: GeoBatchReanalyzeItem) => ({
            item,
            status: null,
            stage: item.skipped ? 'skipped' : 'queued',
          })),
        );
        setRound((prev: number) => prev + 1);
      } catch (err) {
        setError(getApiErrorMessage(err, '提交批量重新分析失败，请稍后重试'));
      } finally {
        setSubmitting(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!round) return undefined;
    let cancelled = false;
    const poll = async () => {
      while (!cancelled) {
        await sleep(POLL_INTERVAL_MS);
        if (cancelled) return;
        const pending = rowsRef.current.filter(
          (row: BatchRow) => row.stage === 'queued' || row.stage === 'running',
        );
        if (!pending.length) return;
        const updates = await Promise.all(
          pending.map(async (row: BatchRow) => {
            const window = row.item.window;
            if (!window) return null;
            try {
              const status = await fetchAnalyzeStatus(row.item.category, window);
              return { category: row.item.category, status };
            } catch {
              return null;
            }
          }),
        );
        if (cancelled) return;
        const statusMap = new Map<string, GeoAnalyzeStatusResponse>();
        updates.forEach((update) => {
          if (update) statusMap.set(update.category, update.status);
        });
        setRows((prev: BatchRow[]) =>
          prev.map((row: BatchRow) => {
            const status = statusMap.get(row.item.category);
            if (!status) return row;
            const baseline = baselineRef.current.get(row.item.category) ?? null;
            return { ...row, status, stage: deriveStage(row.item, status, baseline) };
          }),
        );
      }
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, [round]);

  return { rows, isRunning, submitting, message, error, submit };
}
