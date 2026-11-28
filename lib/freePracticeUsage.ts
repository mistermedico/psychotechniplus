import { supabase } from './supabase';
import { serverDateKey } from '../utils/date';
import {singleFlight,withDeadline} from '../utils/trainingReliability';

export interface FreePracticeUsage {
  date: string;
  count: number;
  lastStartedAt: string | null;
}

export interface FreePracticeClaim {
  allowed: boolean;
  reason?: string;
  usage: FreePracticeUsage;
}

export function emptyFreePracticeUsage(): FreePracticeUsage {
  return { date: serverDateKey(), count: 0, lastStartedAt: null };
}

export function getFreePracticeBlock(
  usage: FreePracticeUsage,
  dailyLimit: number,
  cooldownMinutes: number,
): string | null {
  const limit = Math.max(1, dailyLimit);
  const current = usage.date === serverDateKey() ? usage : emptyFreePracticeUsage();

  if (current.count >= limit) {
    return `הגעת למגבלת ${limit} סשנים חינמיים להיום. אפשר לשדרג לפרימיום או לחזור מחר.`;
  }

  if (cooldownMinutes > 0 && current.lastStartedAt) {
    const lastStarted = new Date(current.lastStartedAt).getTime();
    if (Number.isFinite(lastStarted)) {
      const nextAllowed = lastStarted + cooldownMinutes * 60 * 1000;
      const remainingMs = nextAllowed - Date.now();
      if (remainingMs > 0) {
        return `יש להמתין עוד ${Math.ceil(remainingMs / 60000)} דקות לפני סשן חינמי נוסף.`;
      }
    }
  }

  return null;
}

export async function loadFreePracticeUsage(
  userId: string,
  _isGuest: boolean,
): Promise<FreePracticeUsage> {
  if (!userId) return emptyFreePracticeUsage();

  const auth=await withDeadline(()=>supabase.auth.getSession(),5000);
  if(auth.data.session?.user?.id!==userId)throw new Error('Authorization changed');
  const { data, error } = await withDeadline(signal=>supabase.rpc('get_my_free_practice_usage').abortSignal(signal),8000);
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    date: row?.usage_date ?? serverDateKey(),
    count: Math.max(0, Number(row?.session_count) || 0),
    lastStartedAt: row?.last_started_at ?? null,
  };
}

type ClaimInput={userId:string;isGuest:boolean;dailyLimit:number;cooldownMinutes:number;attemptKey?:string};
const claimOnce=singleFlight<string,FreePracticeClaim>();
export function claimFreePracticeSession(input:ClaimInput):Promise<FreePracticeClaim>{
  return claimOnce(input.userId+':'+(input.attemptKey??'practice'),()=>claimFreePracticeSessionInternal(input));
}
async function claimFreePracticeSessionInternal(input:ClaimInput):Promise<FreePracticeClaim>{
  const dailyLimit = Math.max(1, input.dailyLimit);
  const cooldownMinutes = Math.max(0, input.cooldownMinutes);

  if (!input.userId) {
    return {
      allowed: false,
      reason: 'לא נמצא חשבון משתמש פעיל.',
      usage: emptyFreePracticeUsage(),
    };
  }

  const {data:auth}=await withDeadline(()=>supabase.auth.getSession(),5000);
  if(auth.session?.user?.id!==input.userId)throw new Error('Authorization changed during session startup');
  const { data, error } = await withDeadline(signal=>supabase.rpc('claim_free_practice_session', {
    p_daily_limit: dailyLimit,
    p_cooldown_minutes: cooldownMinutes,
  }).abortSignal(signal),8000);
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  return {
    allowed: Boolean(row?.allowed),
    reason: row?.reason ?? undefined,
    usage: {
      date: row?.usage_date ?? serverDateKey(),
      count: Math.max(0, Number(row?.session_count) || 0),
      lastStartedAt: row?.last_started_at ?? null,
    },
  };
}
