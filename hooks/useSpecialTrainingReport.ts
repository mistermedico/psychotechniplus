import { useCallback, useEffect, useRef, useState } from 'react';
import { useUserStore } from '../store/userStore';
import { makeTrainingId, saveTrainingReport, type ReportKind, type TrainingReport } from '../lib/trainingReports';

type Summary = Pick<TrainingReport, 'title' | 'total' | 'correct' | 'skipped' | 'score' | 'cognitiveMetrics'> & { durationMs?: number };
type Attempt = { id: string; userId: string; startedAt: string; saved: boolean; report?: TrainingReport; pending?: Promise<boolean> };
export type ReportSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export function useSpecialTrainingReport(kind: Exclude<ReportKind, 'practice'>) {
  const attempt = useRef<Attempt | null>(null);
  const mounted = useRef(true);
  const [status, setStatus] = useState<ReportSaveStatus>('idle');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const begin = useCallback(() => {
    attempt.current = { id: makeTrainingId(), userId: useUserStore.getState().userId, startedAt: new Date().toISOString(), saved: false };
    setStatus('idle');
  }, []);

  const persist = useCallback((current: Attempt): Promise<boolean> => {
    if (!current.report || !current.userId || current.userId !== useUserStore.getState().userId) return Promise.resolve(false);
    if (current.saved) return Promise.resolve(true);
    if (current.pending) return current.pending;
    if (mounted.current && attempt.current === current) setStatus('saving');
    current.pending = saveTrainingReport(current.report).catch(() => false).then(saved => {
      current.saved = saved;
      if (mounted.current && attempt.current === current) setStatus(saved ? 'saved' : 'error');
      return saved;
    }).finally(() => { current.pending = undefined; });
    return current.pending;
  }, []);

  const save = useCallback((summary: Summary): Promise<boolean> => {
    const current = attempt.current;
    if (!current) return Promise.resolve(false);
    // Freeze the completed result once. Retrying never generates another report ID.
    if (!current.report) {
      const now = new Date();
      const { durationMs, ...metrics } = summary;
      current.report = { id: current.id, userId: current.userId, kind, startedAt: current.startedAt,
        completedAt: now.toISOString(), durationMs: durationMs ?? Math.max(0, now.getTime() - Date.parse(current.startedAt)), ...metrics };
    }
    return persist(current);
  }, [kind, persist]);

  const retry = useCallback(() => attempt.current ? persist(attempt.current) : Promise.resolve(false), [persist]);
  return { begin, save, status, retry };
}
