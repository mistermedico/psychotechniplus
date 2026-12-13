export type PerformanceArea = 'lab' | 'reasoning';

// The starter collection stays available without a subscription or a daily quota.
// Keep this shared by the menu, start handlers and the comparison screen.
export const FREE_LAB_MODULES = ['memory', 'reaction', 'pressure', 'switching', 'coding', 'scanning', 'sequence'] as const;
export const FREE_REASONING_MODULES = ['a', 'rules', 'visual'] as const;
export const FREE_VISUAL_SEARCH_LIMIT = 6;

const LAB_MODULES = [...FREE_LAB_MODULES, 'spatial', 'inhibition', 'dual', 'reverse-memory', 'n-back', 'go-no-go'];
const REASONING_MODULES = [...FREE_REASONING_MODULES, 'b', 'c', 'expert', 'd', 'e', 'challenge', 'construction', 'visual-advanced'];

export function canAccessPerformanceModule(
  area: PerformanceArea,
  moduleId: string,
  isPremium: boolean,
  isAdmin = false,
): boolean {
  const known = area === 'lab' ? LAB_MODULES : area === 'reasoning' ? REASONING_MODULES : [];
  if (!known.includes(moduleId)) return false;
  if (isPremium || isAdmin) return true;
  const starter: readonly string[] = area === 'lab' ? FREE_LAB_MODULES : FREE_REASONING_MODULES;
  return starter.includes(moduleId);
}
