import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from "../../components/HebrewText";
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from '../../utils/haptics';
import { supabase } from '../../lib/supabase';
import { fetchAllAdminRows } from '../../lib/db';
import { useAdminStore } from '../../store/adminStore';
import { Colors } from '../../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../../constants/theme';
import { logger } from '../../utils/logger';
import AdminSyncToolbar from '../../components/AdminSyncToolbar';

interface RealUser {
  id: string;
  name: string;
  email?: string;
  selected_target_id: string | null;
  has_completed_onboarding: boolean;
  is_premium: boolean;
  streak: number;
  longest_streak: number;
  level: number;
  xp: number;
  total_sessions: number;
  total_correct: number;
  total_answered: number;
  last_practiced_date: string | null;
  created_at: string;
  updated_at: string;
  sessions_last_7_days: number;
  avg_score: number;
  total_time_seconds: number;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  banned_until: string | null;
}

interface AdminUserProfileRow {
  id: string;
  name: string | null;
  email: string | null;
  selected_target_id: string | null;
  has_completed_onboarding: boolean | null;
  is_premium: boolean | null;
  streak: number | null;
  longest_streak: number | null;
  level: number | null;
  xp: number | null;
  total_sessions: number | null;
  total_correct: number | null;
  total_answered: number | null;
  last_practiced_date: string | null;
  created_at: string;
  updated_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  banned_until: string | null;
}

interface SessionRow {
  id: string;
  user_id: string;
  mode: string | null;
  topic_id: string | null;
  total_questions: number | null;
  correct_answers: number | null;
  score: number | null;
  time_spent_seconds: number | null;
  completed_at: string | null;
}

interface AdminUserAuditRow {
  id: string;
  user_id: string;
  admin_user_id: string | null;
  admin_email: string | null;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

type SortKey = 'sessions' | 'level' | 'streak' | 'correct_rate' | 'joined' | 'recent';
type UserSegment =
  | 'all'
  | 'free'
  | 'premium'
  | 'active7'
  | 'suspended'
  | 'never_signed_in'
  | 'low_accuracy'
  | 'incomplete_onboarding';

function formatDate(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('he-IL');
}

function formatDateTime(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });
}

function getPerformanceLevel(totalCorrect: number, totalAnswered: number): { label: string; color: string } {
  if (totalAnswered === 0) return { label: 'מתחיל', color: Colors.textTertiary };
  const rate = totalCorrect / totalAnswered;
  if (rate >= 0.75) return { label: 'מתקדם', color: Colors.success };
  if (rate >= 0.45) return { label: 'בינוני', color: Colors.warning };
  return { label: 'צריך חיזוק', color: Colors.danger };
}

function getAccuracy(user: RealUser): number {
  return user.total_answered > 0 ? Math.round((user.total_correct / user.total_answered) * 100) : 0;
}

function isSuspended(user: Pick<RealUser, 'banned_until'>): boolean {
  if (!user.banned_until) return false;
  const timestamp = new Date(user.banned_until).getTime();
  return Number.isFinite(timestamp) && timestamp > Date.now();
}

function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} דק׳`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} ש׳ ${rest} דק׳` : `${hours} ש׳`;
}

function formatAuditAction(action: string): string {
  const labels: Record<string, string> = {
    grant_premium: 'הענקת פרימיום',
    remove_premium: 'הסרת פרימיום',
    update_profile: 'עדכון פרופיל',
    reset_progress: 'איפוס התקדמות',
    revoke_sessions: 'ניתוק מכל המכשירים',
    suspend_24h: 'השעיה ל־24 שעות',
    suspend_7d: 'השעיה ל־7 ימים',
    suspend_30d: 'השעיה ל־30 יום',
    suspend_custom: 'השעיה מותאמת',
    suspend_indefinite: 'השעיה ללא הגבלת זמן',
    unsuspend: 'ביטול השעיה',
    confirm_email: 'אימות מייל ידני',
    resend_verification: 'שליחת אימות מחדש',
    change_email: 'שינוי כתובת מייל',
    delete_user: 'מחיקת משתמש',
  };
  return labels[action] ?? action;
}

export default function UsersScreen() {
  const insets = useSafeAreaInsets();
  const { targets } = useAdminStore();
  const [users, setUsers] = useState<RealUser[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('recent');
  const [segment, setSegment] = useState<UserSegment>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [inactiveFilter, setInactiveFilter] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadingRef = useRef(false);

  const loadUsers = useCallback(async (silent = false) => {
    if (loadingRef.current) {
      setRefreshing(false);
      if (!silent) setLoading(false);
      return;
    }
    loadingRef.current = true;
    if (!silent) setLoading(true);
    setSyncError(null);
    try {
      const [{ data: profiles, error: profilesError }, sessionRows] = await Promise.all([
        supabase.rpc('admin_list_user_profiles'),
        // Paginated: a single PostgREST response is capped at 1000 rows.
        fetchAllAdminRows<SessionRow>((from, to) => supabase
          .from('practice_sessions')
          .select('id,user_id,mode,topic_id,total_questions,correct_answers,score,time_spent_seconds,completed_at')
          .order('completed_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to), 'admin:users'),
      ]);

      if (profilesError) throw profilesError;

      const allSessions = (sessionRows ?? []) as SessionRow[];
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const sessionsByUser = new Map<string, SessionRow[]>();
      for (const session of allSessions) {
        if (!session.user_id) continue;
        const list = sessionsByUser.get(session.user_id) ?? [];
        list.push(session);
        sessionsByUser.set(session.user_id, list);
      }

      const mapped = ((profiles ?? []) as AdminUserProfileRow[]).map(profile => {
        const userSessions = sessionsByUser.get(profile.id) ?? [];
        const answeredFromSessions = userSessions.reduce((sum, session) => sum + (session.total_questions ?? 0), 0);
        const correctFromSessions = userSessions.reduce((sum, session) => sum + (session.correct_answers ?? 0), 0);
        const totalSessions = Math.max(profile.total_sessions ?? 0, userSessions.length);
        const totalAnswered = Math.max(profile.total_answered ?? 0, answeredFromSessions);
        const totalCorrect = Math.max(profile.total_correct ?? 0, correctFromSessions);
        const avgScore = userSessions.length > 0
          ? Math.round(userSessions.reduce((sum, session) => sum + (session.score ?? 0), 0) / userSessions.length)
          : 0;
        const lastSession = userSessions.find(session => !!session.completed_at);
        const sessionsLast7Days = userSessions.filter(session => {
          if (!session.completed_at) return false;
          return new Date(session.completed_at) >= sevenDaysAgo;
        }).length;

        return {
          id: profile.id,
          name: profile.name || profile.email || 'משתמש ללא שם',
          email: profile.email ?? undefined,
          selected_target_id: profile.selected_target_id ?? null,
          has_completed_onboarding: profile.has_completed_onboarding ?? false,
          is_premium: profile.is_premium ?? false,
          streak: profile.streak ?? 0,
          longest_streak: profile.longest_streak ?? 0,
          level: profile.level ?? 1,
          xp: profile.xp ?? 0,
          total_sessions: totalSessions,
          total_correct: totalCorrect,
          total_answered: totalAnswered,
          last_practiced_date: lastSession?.completed_at ?? profile.last_practiced_date ?? null,
          created_at: profile.created_at,
          updated_at: profile.updated_at,
          sessions_last_7_days: sessionsLast7Days,
          avg_score: avgScore,
          total_time_seconds: userSessions.reduce((sum, session) => sum + (session.time_spent_seconds ?? 0), 0),
          last_sign_in_at: profile.last_sign_in_at ?? null,
          email_confirmed_at: profile.email_confirmed_at ?? null,
          banned_until: profile.banned_until ?? null,
        } satisfies RealUser;
      });

      setUsers(mapped);
      setSessions(allSessions);
      setLastSyncedAt(new Date().toISOString());
    } catch (error: any) {
      const message = error?.message ?? 'לא ניתן לטעון משתמשים כרגע';
      setSyncError(message);
      logger.error('admin:users', 'שגיאה בטעינת משתמשים', message);
      if (!silent) Alert.alert('שגיאה', message);
    } finally {
      loadingRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();

    const scheduleReload = () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(() => {
        if (!loadingRef.current) loadUsers(true);
      }, 900);
    };

    const channel = supabase
      .channel('admin-users-live-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_profiles' }, scheduleReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'practice_sessions' }, scheduleReload)
      .subscribe();

    return () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      supabase.removeChannel(channel);
    };
  }, [loadUsers]);

  const sevenDaysAgoDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 7);
    return date;
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    let list = users.filter(user => (
      !term ||
      user.name.toLowerCase().includes(term) ||
      (user.email ?? '').toLowerCase().includes(term) ||
      user.id.toLowerCase().includes(term)
    ));

    if (inactiveFilter) {
      list = list.filter(user => !user.last_practiced_date || new Date(user.last_practiced_date) < sevenDaysAgoDate);
    }

    if (segment === 'free') list = list.filter(user => !user.is_premium);
    if (segment === 'premium') list = list.filter(user => user.is_premium);
    if (segment === 'active7') list = list.filter(user => user.sessions_last_7_days > 0);
    if (segment === 'suspended') list = list.filter(user => isSuspended(user));
    if (segment === 'never_signed_in') list = list.filter(user => !user.last_sign_in_at);
    if (segment === 'low_accuracy') list = list.filter(user => user.total_answered >= 10 && getAccuracy(user) < 45);
    if (segment === 'incomplete_onboarding') list = list.filter(user => !user.has_completed_onboarding);

    return [...list].sort((a, b) => {
      if (sortKey === 'sessions') return b.total_sessions - a.total_sessions;
      if (sortKey === 'level') return b.level - a.level;
      if (sortKey === 'streak') return b.streak - a.streak;
      if (sortKey === 'joined') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortKey === 'recent') return new Date(b.last_practiced_date ?? b.updated_at ?? 0).getTime() - new Date(a.last_practiced_date ?? a.updated_at ?? 0).getTime();
      return getAccuracy(b) - getAccuracy(a);
    });
  }, [inactiveFilter, search, segment, sevenDaysAgoDate, sortKey, users]);

  const stats = useMemo(() => ({
    total: users.length,
    active7: users.filter(user => user.sessions_last_7_days > 0).length,
    premium: users.filter(user => user.is_premium).length,
    suspended: users.filter(user => isSuspended(user)).length,
    sessions: users.reduce((sum, user) => sum + user.total_sessions, 0),
    avgAccuracy: users.length
      ? Math.round(users.reduce((sum, user) => sum + getAccuracy(user), 0) / users.length)
      : 0,
  }), [users]);

  const selectedUser = users.find(user => user.id === selectedUserId);
  const selectedSessions = selectedUser ? sessions.filter(session => session.user_id === selectedUser.id) : [];

  const onRefresh = () => {
    setRefreshing(true);
    loadUsers(true);
  };

  const handleExportCSV = () => {
    const header = 'מזהה,שם,אימייל,פרימיום,מושעה,אימייל מאומת,אונבורדינג,מסלול,רמה,XP,סשנים,דיוק,פעיל בשבוע האחרון,זמן תרגול בדקות,הצטרף,כניסה אחרונה,פעילות אחרונה';
    const rows = filtered.map(user => [
      user.id,
      user.name,
      user.email ?? '',
      user.is_premium ? 'כן' : 'לא',
      isSuspended(user) ? 'כן' : 'לא',
      user.email_confirmed_at ? 'כן' : 'לא',
      user.has_completed_onboarding ? 'כן' : 'לא',
      targets.find(targetItem => targetItem.id === user.selected_target_id)?.name ?? '',
      String(user.level),
      String(user.xp),
      String(user.total_sessions),
      `${getAccuracy(user)}%`,
      String(user.sessions_last_7_days),
      String(Math.round(user.total_time_seconds / 60)),
      formatDate(user.created_at),
      formatDateTime(user.last_sign_in_at),
      formatDateTime(user.last_practiced_date),
    ].map(value => `"${String(value).replace(/"/g, '""')}"`).join(','));

    const csv = '\uFEFF' + [header, ...rows].join('\n');
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `psychotechniplus-users-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      return;
    }

    Alert.alert('יצוא CSV', `נוצר CSV עבור ${filtered.length} משתמשים. הורדה ישירה זמינה בגרסת ה-Web של מסך הניהול.`);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={Colors.primary} size="large" />
          <Text style={styles.loadingText}>טוען משתמשים וסשנים מ-Supabase...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (selectedUser) {
    return (
      <UserDetailScreen
        user={selectedUser}
        sessions={selectedSessions}
        onBack={() => { setSelectedUserId(null); loadUsers(true); }}
        onDeleted={() => { setSelectedUserId(null); loadUsers(true); }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <AdminSyncToolbar
        title="ניהול משתמשים"
        subtitle="משתמשים, סשנים, דיוק וסטטוס פרימיום נטענים ישירות מ-Supabase ומתעדכנים בזמן אמת."
        counters={[
          { label: 'משתמשים', value: stats.total, tone: 'primary' },
          { label: 'פעילים השבוע', value: stats.active7, tone: 'success' },
          { label: 'פרימיום', value: stats.premium, tone: 'warning' },
          { label: 'מושעים', value: stats.suspended, tone: stats.suspended > 0 ? 'warning' : 'primary' },
          { label: 'דיוק ממוצע', value: `${stats.avgAccuracy}%`, tone: stats.avgAccuracy >= 60 ? 'success' : 'warning' },
        ]}
      />
      <View style={styles.statsBar}>
        <StatChip label="משתמשים" value={String(stats.total)} />
        <StatChip label="פעילים 7 ימים" value={String(stats.active7)} />
        <StatChip label="פרימיום" value={String(stats.premium)} />
        <StatChip label="מושעים" value={String(stats.suspended)} />
        <StatChip label="סשנים" value={String(stats.sessions)} />
        <StatChip label="דיוק ממוצע" value={`${stats.avgAccuracy}%`} />
      </View>

      <View style={[styles.syncBanner, syncError && styles.syncBannerError]}>
        <View style={styles.syncTextWrap}>
          <Text style={styles.syncTitle}>{syncError ? 'יש בעיית סנכרון' : 'סנכרון חי פעיל'}</Text>
          <Text style={styles.syncSub}>
            {syncError ?? `עודכן לאחרונה: ${lastSyncedAt ? formatDateTime(lastSyncedAt) : '-'}`}
          </Text>
        </View>
        <Pressable
          disabled={loading || refreshing}
          onPress={() => loadUsers()}
          style={[styles.refreshBtn, (loading || refreshing) && { opacity: 0.65 }]}
        >
          <Text style={styles.refreshText}>{loading || refreshing ? 'טוען...' : 'רענן'}</Text>
        </Pressable>
      </View>

      <View style={styles.controlRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="חפש לפי שם, אימייל או מזהה..."
          placeholderTextColor={Colors.textTertiary}
          value={search}
          onChangeText={setSearch}
          textAlign="right"
        />
        <Pressable onPress={handleExportCSV} style={styles.exportBtn}>
          <Text style={styles.exportBtnText}>CSV</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortChips} style={styles.sortScroll}>
        {([
          ['all', 'כולם'],
          ['free', 'חינמיים'],
          ['premium', 'פרימיום'],
          ['active7', 'פעילים השבוע'],
          ['suspended', 'מושעים'],
          ['never_signed_in', 'טרם התחברו'],
          ['low_accuracy', 'דיוק נמוך'],
          ['incomplete_onboarding', 'לא השלימו פתיחה'],
        ] as [UserSegment, string][]).map(([key, label]) => (
          <Pressable key={key} onPress={() => setSegment(key)} style={[styles.segmentChip, segment === key && styles.segmentChipActive]}>
            <Text style={[styles.segmentChipText, segment === key && styles.segmentChipTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortChips} style={styles.sortScroll}>
        <Pressable onPress={() => setInactiveFilter(value => !value)} style={[styles.sortChip, inactiveFilter && styles.sortChipWarning]}>
          <Text style={[styles.sortChipText, inactiveFilter && styles.sortChipTextActive]}>לא פעיל 7+ ימים</Text>
        </Pressable>
        {([
          ['recent', 'אחרון'],
          ['sessions', 'סשנים'],
          ['level', 'רמה'],
          ['streak', 'רצף'],
          ['correct_rate', 'דיוק'],
          ['joined', 'הצטרפות'],
        ] as [SortKey, string][]).map(([key, label]) => (
          <Pressable key={key} onPress={() => setSortKey(key)} style={[styles.sortChip, sortKey === key && styles.sortChipActive]}>
            <Text style={[styles.sortChipText, sortKey === key && styles.sortChipTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.resultCount}>{filtered.length} משתמשים מוצגים</Text>

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={({ item }) => {
          const target = targets.find(targetItem => targetItem.id === item.selected_target_id);
          const perf = getPerformanceLevel(item.total_correct, item.total_answered);

          return (
            <Pressable onPress={() => setSelectedUserId(item.id)} style={({ pressed }) => [styles.userCard, pressed && { opacity: 0.85 }]}>
              <View style={styles.userCardHeader}>
                <View style={styles.userAvatarCircle}>
                  <Text style={styles.userAvatarText}>{item.name.charAt(0).toUpperCase() || '?'}</Text>
                </View>
                <View style={styles.userMainInfo}>
                  <View style={styles.userNameRow}>
                    <Text style={styles.userName}>{item.name}</Text>
                    {item.is_premium && <Text style={styles.premiumTag}>פרימיום</Text>}
                    {isSuspended(item) && <Text style={styles.suspendedTag}>מושעה</Text>}
                  </View>
                  <Text style={styles.userMeta} numberOfLines={1}>
                    {item.email ?? item.id}
                  </Text>
                  <Text style={styles.userMeta} numberOfLines={1}>
                    {target ? `${target.icon} ${target.name}` : 'ללא מסלול'}{!item.has_completed_onboarding ? ' · לא השלים אונבורדינג' : ''}
                  </Text>
                  <Text style={styles.userMeta} numberOfLines={1}>
                    כניסה אחרונה: {formatDateTime(item.last_sign_in_at)} · {item.email_confirmed_at ? 'אימייל מאומת' : 'אימייל לא מאומת'}
                  </Text>
                </View>
                <View style={styles.userLevelBadge}>
                  <Text style={styles.userLevelText}>Lv {item.level}</Text>
                </View>
              </View>

              <View style={styles.userStats}>
                <MiniStat value={String(item.total_sessions)} label="סשנים" />
                <MiniStat value={`${getAccuracy(item)}%`} label="דיוק" />
                <MiniStat value={String(item.sessions_last_7_days)} label="7 ימים" />
                <MiniStat value={String(item.xp)} label="XP" />
              </View>

              <View style={styles.cardFooter}>
                <Text style={styles.userJoined}>פעילות אחרונה: {formatDateTime(item.last_practiced_date)}</Text>
                <View style={[styles.perfPill, { backgroundColor: perf.color + '22', borderColor: perf.color + '55' }]}>
                  <Text style={[styles.perfPillText, { color: perf.color }]}>{perf.label}</Text>
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={(
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyIcon}>👥</Text>
            <Text style={styles.emptyText}>{users.length === 0 ? 'אין משתמשים רשומים עדיין' : 'לא נמצאו תוצאות'}</Text>
            <Text style={styles.emptyHint}>{users.length === 0 ? 'משתמשים יופיעו כאן לאחר הרשמה או פעילות ראשונה' : 'נסה חיפוש או סינון אחר'}</Text>
          </View>
        )}
        contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom + 80, 110) }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}

function UserDetailScreen({
  user,
  sessions,
  onBack,
  onDeleted,
}: {
  user: RealUser;
  sessions: SessionRow[];
  onBack: () => void;
  onDeleted: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { targets, topics, premiumConfig, getUserNote, setUserNote, logActivity } = useAdminStore();
  const [isPremium, setIsPremium] = useState(user.is_premium);
  const [togglingPremium, setTogglingPremium] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [suspensionAction, setSuspensionAction] = useState<string | null>(null);
  const [bannedUntil, setBannedUntil] = useState(user.banned_until);
  const [profileName, setProfileName] = useState(user.name);
  const [selectedTargetId, setSelectedTargetId] = useState(user.selected_target_id);
  const [onboardingComplete, setOnboardingComplete] = useState(user.has_completed_onboarding);
  const [savingProfile, setSavingProfile] = useState(false);
  const [adminNote, setAdminNote] = useState(() => getUserNote(user.id));
  const [savingNote, setSavingNote] = useState(false);
  const [currentEmail, setCurrentEmail] = useState(user.email ?? '');
  const [emailConfirmedAt, setEmailConfirmedAt] = useState(user.email_confirmed_at);
  const [customSuspendHours, setCustomSuspendHours] = useState('72');
  const [authAction, setAuthAction] = useState<string | null>(null);
  const [auditRows, setAuditRows] = useState<AdminUserAuditRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const { data, error } = await supabase
        .from('admin_user_audit')
        .select('id,user_id,admin_user_id,admin_email,action,details,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      setAuditRows((data ?? []) as AdminUserAuditRow[]);
    } catch (error: any) {
      logger.warn('admin:users:audit', 'טעינת היסטוריית ניהול נכשלה', error?.message);
    } finally {
      setAuditLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  const invokeUserAction = async (action: string, extra: Record<string, unknown> = {}) => {
    setAuthAction(action);
    try {
      const { data, error } = await supabase.functions.invoke('admin-manage-user', {
        body: { userId: user.id, action, ...extra },
      });
      if (error) throw error;
      if (data?.error) throw new Error(String(data.error));
      await loadAudit();
      return data;
    } finally {
      setAuthAction(null);
    }
  };

  const handleConfirmEmail = async () => {
    try {
      const data = await invokeUserAction('confirm_email');
      setEmailConfirmedAt(data?.emailConfirmedAt ?? new Date().toISOString());
      logActivity(`אימת ידנית מייל למשתמש ${currentEmail || user.id}`, 'user');
      Alert.alert('עודכן', data?.alreadyConfirmed ? 'המייל כבר היה מאומת.' : 'כתובת המייל סומנה כמאומתת.');
    } catch (error: any) {
      Alert.alert('שגיאה', error?.message ?? 'לא ניתן לאמת את כתובת המייל');
    }
  };

  const handleResendVerification = async () => {
    try {
      await invokeUserAction('resend_verification');
      logActivity(`שלח מחדש אימות מייל למשתמש ${currentEmail || user.id}`, 'user');
      Alert.alert('נשלח', 'מייל האימות נשלח מחדש למשתמש.');
    } catch (error: any) {
      Alert.alert('שגיאה', error?.message ?? 'לא ניתן לשלוח מחדש מייל אימות');
    }
  };

  const handleChangeEmail = () => {
    const normalized = currentEmail.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      Alert.alert('מייל לא תקין', 'הזן כתובת מייל תקינה.');
      return;
    }
    Alert.alert(
      'שינוי כתובת מייל',
      `לשנות את כתובת הכניסה של המשתמש ל-${normalized}? השינוי יחול ישירות על חשבון ה-Auth.`,
      [
        { text: 'ביטול', style: 'cancel' },
        {
          text: 'שנה מייל',
          style: 'destructive',
          onPress: async () => {
            try {
              const data = await invokeUserAction('change_email', { email: normalized });
              setCurrentEmail(data?.email ?? normalized);
              setEmailConfirmedAt(data?.emailConfirmedAt ?? new Date().toISOString());
              logActivity(`שינה מייל משתמש ${user.id} ל-${normalized}`, 'user');
              Alert.alert('עודכן', 'כתובת המייל עודכנה ואומתה.');
            } catch (error: any) {
              Alert.alert('שגיאה', error?.message ?? 'לא ניתן לשנות את כתובת המייל');
            }
          },
        },
      ],
    );
  };

  const handleRevokeSessions = () => {
    Alert.alert(
      'ניתוק מכל המכשירים',
      'לנתק את המשתמש מכל הסשנים הפעילים? הוא יידרש להתחבר מחדש.',
      [
        { text: 'ביטול', style: 'cancel' },
        {
          text: 'נתק',
          style: 'destructive',
          onPress: async () => {
            setAuthAction('revoke_sessions');
            try {
              const { data, error } = await supabase.rpc('admin_revoke_user_sessions', { p_user_id: user.id });
              if (error) throw error;
              await loadAudit();
              logActivity(`ניתק את כל הסשנים של משתמש ${currentEmail || user.id}`, 'user');
              Alert.alert('הושלם', `בוטלו ${Number(data ?? 0)} סשנים פעילים.`);
            } catch (error: any) {
              Alert.alert('שגיאה', error?.message ?? 'לא ניתן לנתק את הסשנים');
            } finally {
              setAuthAction(null);
            }
          },
        },
      ],
    );
  };

  const handleTogglePremium = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setTogglingPremium(true);
    const next = !isPremium;
    try {
      const { error } = await supabase.rpc('admin_set_user_premium', {
        p_user_id: user.id,
        p_is_premium: next,
      });
      if (error) throw error;
      setIsPremium(next);
      logActivity(`${next ? 'העניק' : 'הסיר'} Premium למשתמש ${user.email ?? user.id}`, 'user');
      Alert.alert('עודכן', next ? 'המשתמש עודכן לפרימיום' : 'פרימיום הוסר מהמשתמש');
    } catch (error: any) {
      Alert.alert('שגיאה', error?.message ?? 'לא ניתן לעדכן סטטוס פרימיום');
    } finally {
      setTogglingPremium(false);
    }
  };

  const handleSaveProfile = async () => {
    const normalizedName = profileName.trim();
    if (!normalizedName) {
      Alert.alert('שם לא תקין', 'שם המשתמש לא יכול להיות ריק.');
      return;
    }
    setSavingProfile(true);
    try {
      const { error } = await supabase.rpc('admin_update_user_profile', {
        p_user_id: user.id,
        p_name: normalizedName,
        p_selected_target_id: selectedTargetId,
        p_has_completed_onboarding: onboardingComplete,
      });
      if (error) throw error;
      logActivity(`עדכן פרטי משתמש ${user.email ?? user.id}`, 'user');
      Alert.alert('נשמר', 'פרטי המשתמש עודכנו.');
    } catch (error: any) {
      Alert.alert('שגיאה', error?.message ?? 'לא ניתן לעדכן את פרטי המשתמש');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      setUserNote(user.id, adminNote.trim());
      logActivity(`עדכן הערת מנהל למשתמש ${user.email ?? user.id}`, 'user');
      Alert.alert('נשמר', 'הערת המנהל נשמרה.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleResetProgress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    Alert.alert(
      'איפוס התקדמות',
      `לאפס את כל ההתקדמות של ${user.name}? סשנים, ELO, תגים, XP ורצף יימחקו. החשבון עצמו יישאר קיים.`,
      [
        { text: 'ביטול', style: 'cancel' },
        {
          text: 'אפס התקדמות',
          style: 'destructive',
          onPress: async () => {
            setResetting(true);
            try {
              const { error } = await supabase.rpc('admin_reset_user_progress', { p_user_id: user.id });
              if (error) throw error;
              logActivity(`איפס התקדמות למשתמש ${user.email ?? user.id}`, 'user');
              Alert.alert('הושלם', 'התקדמות המשתמש אופסה בהצלחה.', [{ text: 'אישור', onPress: onBack }]);
            } catch (error: any) {
              Alert.alert('שגיאה', error?.message ?? 'לא ניתן לאפס את התקדמות המשתמש');
            } finally {
              setResetting(false);
            }
          },
        },
      ]
    );
  };

  const handleSuspension = async (
    action: 'suspend_24h' | 'suspend_7d' | 'suspend_30d' | 'suspend_indefinite' | 'suspend_custom' | 'unsuspend'
  ) => {
    setSuspensionAction(action);
    try {
      const hours = action === 'suspend_custom' ? Math.round(Number(customSuspendHours)) : undefined;
      if (action === 'suspend_custom' && (!Number.isFinite(hours) || !hours || hours < 1)) {
        Alert.alert('משך לא תקין', 'הזן מספר שעות גדול מאפס.');
        return;
      }
      const data = await invokeUserAction(action, hours ? { hours } : {});
      setBannedUntil(data?.bannedUntil ?? null);
      const label = action === 'unsuspend' ? 'ביטל השעיה' : 'השעה';
      logActivity(`${label} משתמש ${currentEmail || user.id}`, 'user');
      Alert.alert('עודכן', action === 'unsuspend' ? 'ההשעה בוטלה.' : 'המשתמש הושעה בהצלחה.');
    } catch (error: any) {
      Alert.alert('שגיאה', error?.message ?? 'לא ניתן לעדכן את מצב ההשעיה');
    } finally {
      setSuspensionAction(null);
    }
  };

  const handleDeleteUser = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    Alert.alert(
      'מחיקת משתמש',
      `האם למחוק את ${user.name} לגמרי?\nהפעולה אינה הפיכה ותמחק גם נתוני סשנים.`,
      [
        { text: 'ביטול', style: 'cancel' },
        {
          text: 'מחק',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              const { error } = await supabase.functions.invoke('admin-delete-user', { body: { userId: user.id } });
              if (error) throw error;
              Alert.alert('נמחק', `המשתמש ${user.name} נמחק בהצלחה`, [{ text: 'אישור', onPress: onDeleted }]);
            } catch (error: any) {
              Alert.alert('שגיאה', error?.message ?? 'לא ניתן למחוק את המשתמש');
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  const target = targets.find(item => item.id === user.selected_target_id);
  const suspended = isSuspended({ banned_until: bannedUntil });
  const perf = getPerformanceLevel(user.total_correct, user.total_answered);
  const topicSummary = useMemo(() => {
    const byTopic = new Map<string, { topicId: string; sessions: number; correct: number; total: number; time: number }>();
    for (const session of sessions) {
      const topicId = session.topic_id ?? 'unknown';
      const current = byTopic.get(topicId) ?? { topicId, sessions: 0, correct: 0, total: 0, time: 0 };
      current.sessions += 1;
      current.correct += session.correct_answers ?? 0;
      current.total += session.total_questions ?? 0;
      current.time += session.time_spent_seconds ?? 0;
      byTopic.set(topicId, current);
    }
    return [...byTopic.values()]
      .map(row => ({
        ...row,
        accuracy: row.total > 0 ? Math.round((row.correct / row.total) * 100) : 0,
        topic: topics.find(item => item.id === row.topicId),
      }))
      .sort((a, b) => b.sessions - a.sessions)
      .slice(0, 8);
  }, [sessions, topics]);
  const modeSummary = useMemo(() => {
    const byMode = new Map<string, number>();
    for (const session of sessions) {
      const mode = session.mode || 'practice';
      byMode.set(mode, (byMode.get(mode) ?? 0) + 1);
    }
    return [...byMode.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [sessions]);
  const premiumAccessRows = [
    { label: 'כל הנושאים', active: isPremium && premiumConfig.premiumFeatures.allTopics },
    { label: 'סימולציות מלאות', active: isPremium && premiumConfig.premiumFeatures.simulations },
    { label: 'שאלות ללא הגבלה', active: isPremium && premiumConfig.premiumFeatures.unlimitedQuestions },
    { label: 'תרגול אדפטיבי', active: isPremium && premiumConfig.premiumFeatures.adaptiveAlgorithm },
    { label: 'מצב מהירות', active: isPremium && premiumConfig.premiumFeatures.speedMode },
    { label: 'ללא מודעות', active: isPremium },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={[styles.detailContent, { paddingBottom: Math.max(insets.bottom + 48, 80) }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <AdminSyncToolbar
          title="כרטיס משתמש"
          subtitle="שינוי פרימיום, מחיקה ונתוני ביצועים נשמרים ב-Supabase ומשתקפים בחזרה ברשימת המשתמשים."
          counters={[
            { label: 'סשנים', value: user.total_sessions, tone: 'primary' },
            { label: 'דיוק', value: `${getAccuracy(user)}%`, tone: getAccuracy(user) >= 60 ? 'success' : 'warning' },
            { label: 'רמה', value: user.level, tone: 'primary' },
            { label: 'סטטוס', value: isPremium ? 'פרימיום' : 'חינמי', tone: isPremium ? 'warning' : 'primary' },
          ]}
        />
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backBtnText}>חזרה לרשימה</Text>
        </Pressable>

        <View style={styles.detailHeader}>
          <View style={[styles.userAvatarCircle, styles.detailAvatar]}>
            <Text style={[styles.userAvatarText, styles.detailAvatarText]}>{user.name.charAt(0).toUpperCase() || '?'}</Text>
          </View>
          <Text style={styles.detailName}>{user.name}</Text>
          <Text style={styles.detailSub}>{currentEmail || user.id}</Text>
          <Text style={styles.detailSub}>{target ? `${target.icon} ${target.name}` : 'ללא מסלול'}</Text>
          <View style={styles.detailStatusRow}>
            <Text style={[styles.authStatusTag, emailConfirmedAt ? styles.authStatusGood : styles.authStatusWarn]}>
              {emailConfirmedAt ? 'אימייל מאומת' : 'אימייל לא מאומת'}
            </Text>
            {suspended && <Text style={styles.suspendedTag}>מושעה עד {formatDateTime(bannedUntil)}</Text>}
          </View>
          <View style={[styles.perfPill, { backgroundColor: perf.color + '22', borderColor: perf.color + '55', marginTop: 8 }]}>
            <Text style={[styles.perfPillText, { color: perf.color }]}>{perf.label}</Text>
          </View>
        </View>

        <View style={styles.detailGrid}>
          <MiniDetail label="סשנים" value={String(user.total_sessions)} />
          <MiniDetail label="דיוק" value={`${getAccuracy(user)}%`} />
          <MiniDetail label="פעיל השבוע" value={String(user.sessions_last_7_days)} />
          <MiniDetail label="רצף" value={String(user.streak)} />
          <MiniDetail label="XP" value={String(user.xp)} />
          <MiniDetail label="ציון ממוצע" value={user.avg_score ? `${user.avg_score}%` : '-'} />
          <MiniDetail label="כניסה אחרונה" value={formatDate(user.last_sign_in_at)} />
          <MiniDetail label="אימות אימייל" value={emailConfirmedAt ? 'מאומת' : 'לא'} />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>עריכת משתמש</Text>
          <Text style={styles.fieldLabel}>שם תצוגה</Text>
          <TextInput
            value={profileName}
            onChangeText={setProfileName}
            style={styles.adminInput}
            placeholder="שם המשתמש"
            placeholderTextColor={Colors.textTertiary}
            textAlign="right"
          />

          <Text style={styles.fieldLabel}>מסלול פעיל</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.targetPicker}>
            {targets.filter(item => item.isActive !== false).map(item => (
              <Pressable
                key={item.id}
                onPress={() => setSelectedTargetId(item.id)}
                style={[styles.targetChip, selectedTargetId === item.id && styles.targetChipActive]}
              >
                <Text style={[styles.targetChipText, selectedTargetId === item.id && styles.targetChipTextActive]}>
                  {item.icon} {item.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.inlineControlRow}>
            <View style={styles.inlineControlTextWrap}>
              <Text style={styles.inlineControlTitle}>אונבורדינג</Text>
              <Text style={styles.inlineControlSub}>
                {onboardingComplete ? 'המשתמש מסומן כמי שהשלים פתיחה' : 'בכניסה הבאה המשתמש יידרש להשלים פתיחה'}
              </Text>
            </View>
            <Pressable
              onPress={() => setOnboardingComplete(value => !value)}
              style={[styles.statusToggle, onboardingComplete && styles.statusToggleActive]}
            >
              <Text style={[styles.statusToggleText, onboardingComplete && styles.statusToggleTextActive]}>
                {onboardingComplete ? 'הושלם' : 'לא הושלם'}
              </Text>
            </Pressable>
          </View>

          <Pressable onPress={handleSaveProfile} disabled={savingProfile} style={[styles.actionBtn, styles.actionBtnPrimary]}>
            {savingProfile ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.actionBtnText}>שמור פרטים</Text>}
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>הערת מנהל פנימית</Text>
          <TextInput
            value={adminNote}
            onChangeText={setAdminNote}
            style={[styles.adminInput, styles.adminNoteInput]}
            placeholder="למשל: פנה לתמיכה, בקשת החזר, משתמש בדיקה..."
            placeholderTextColor={Colors.textTertiary}
            textAlign="right"
            multiline
          />
          <Pressable onPress={handleSaveNote} disabled={savingNote} style={[styles.actionBtn, styles.actionBtnSecondary]}>
            {savingNote ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.actionBtnText}>שמור הערה</Text>}
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>ניהול חשבון ו-Auth</Text>
          <Text style={styles.fieldLabel}>כתובת מייל לחשבון</Text>
          <TextInput
            value={currentEmail}
            onChangeText={setCurrentEmail}
            style={styles.adminInput}
            placeholder="user@example.com"
            placeholderTextColor={Colors.textTertiary}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textAlign="right"
          />
          <Pressable
            onPress={handleChangeEmail}
            disabled={!!authAction}
            style={[styles.actionBtn, styles.actionBtnSecondary]}
          >
            <Text style={styles.actionBtnText}>{authAction === 'change_email' ? 'מעדכן...' : 'שנה כתובת מייל'}</Text>
          </Pressable>

          <View style={styles.actionGrid}>
            {!emailConfirmedAt ? (
              <>
                <Pressable
                  onPress={handleConfirmEmail}
                  disabled={!!authAction}
                  style={[styles.actionBtn, styles.actionBtnSuccess, styles.actionGridBtn]}
                >
                  <Text style={styles.actionBtnText}>{authAction === 'confirm_email' ? 'מעדכן...' : 'אמת מייל ידנית'}</Text>
                </Pressable>
                <Pressable
                  onPress={handleResendVerification}
                  disabled={!!authAction}
                  style={[styles.actionBtn, styles.actionBtnSecondary, styles.actionGridBtn]}
                >
                  <Text style={styles.actionBtnText}>{authAction === 'resend_verification' ? 'שולח...' : 'שלח אימות מחדש'}</Text>
                </Pressable>
              </>
            ) : (
              <View style={[styles.accessStatusCard, styles.accessStatusPremium, styles.actionGridBtn]}>
                <Text style={styles.accessStatusTitle}>המייל מאומת</Text>
                <Text style={styles.accessStatusText}>{formatDateTime(emailConfirmedAt)}</Text>
              </View>
            )}
          </View>

          <Pressable
            onPress={handleRevokeSessions}
            disabled={!!authAction}
            style={[styles.actionBtn, styles.actionBtnWarning]}
          >
            <Text style={styles.actionBtnText}>{authAction === 'revoke_sessions' ? 'מנתק...' : 'נתק את המשתמש מכל המכשירים'}</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>בקרת גישה ופרימיום</Text>
          <View style={[styles.accessStatusCard, isPremium ? styles.accessStatusPremium : styles.accessStatusFree]}>
            <Text style={styles.accessStatusTitle}>{isPremium ? 'משתמש פרימיום פעיל' : 'משתמש חינמי'}</Text>
            <Text style={styles.accessStatusText}>
              {isPremium
                ? 'גישה מלאה, ללא מודעות וללא מגבלת סשנים יומית.'
                : 'גישה בסיסית עם מגבלות חינמיות ומודעות לא פולשניות.'}
            </Text>
          </View>
          <View style={styles.accessRows}>
            {premiumAccessRows.map(row => (
              <View key={row.label} style={styles.accessRowItem}>
                <Text style={[styles.accessRowMark, { color: row.active ? Colors.success : Colors.textTertiary }]}>
                  {row.active ? '✓' : '—'}
                </Text>
                <Text style={styles.accessRowText}>{row.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>פעולות מנהל</Text>
          <Pressable
            onPress={handleTogglePremium}
            disabled={togglingPremium}
            style={[styles.actionBtn, isPremium ? styles.actionBtnWarning : styles.actionBtnPrimary]}
          >
            {togglingPremium
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={styles.actionBtnText}>{isPremium ? 'הסר פרימיום' : 'הפוך לפרימיום'}</Text>}
          </Pressable>

          <View style={styles.actionGrid}>
            {suspended ? (
              <Pressable
                onPress={() => handleSuspension('unsuspend')}
                disabled={!!suspensionAction}
                style={[styles.actionBtn, styles.actionBtnSuccess, styles.actionGridBtn]}
              >
                <Text style={styles.actionBtnText}>{suspensionAction ? 'מעדכן...' : 'בטל השעיה'}</Text>
              </Pressable>
            ) : (
              <>
                <Pressable
                  onPress={() => handleSuspension('suspend_24h')}
                  disabled={!!suspensionAction}
                  style={[styles.actionBtn, styles.actionBtnWarning, styles.actionGridBtn]}
                >
                  <Text style={styles.actionBtnText}>השעיה 24 שעות</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSuspension('suspend_7d')}
                  disabled={!!suspensionAction}
                  style={[styles.actionBtn, styles.actionBtnWarning, styles.actionGridBtn]}
                >
                  <Text style={styles.actionBtnText}>השעיה 7 ימים</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSuspension('suspend_30d')}
                  disabled={!!suspensionAction}
                  style={[styles.actionBtn, styles.actionBtnWarning, styles.actionGridBtn]}
                >
                  <Text style={styles.actionBtnText}>השעיה 30 יום</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSuspension('suspend_indefinite')}
                  disabled={!!suspensionAction}
                  style={[styles.actionBtn, styles.actionBtnDanger, styles.actionGridBtn]}
                >
                  <Text style={styles.actionBtnText}>השעיה ללא הגבלת זמן</Text>
                </Pressable>
              </>
            )}
          </View>

          {!suspended && (
            <View style={styles.inlineControlRow}>
              <TextInput
                value={customSuspendHours}
                onChangeText={setCustomSuspendHours}
                style={[styles.adminInput, { flex: 1 }]}
                placeholder="שעות להשעיה"
                placeholderTextColor={Colors.textTertiary}
                keyboardType="number-pad"
                textAlign="right"
              />
              <Pressable
                onPress={() => handleSuspension('suspend_custom')}
                disabled={!!suspensionAction}
                style={[styles.actionBtn, styles.actionBtnWarning, { minWidth: 150 }]}
              >
                <Text style={styles.actionBtnText}>השעה לפי שעות</Text>
              </Pressable>
            </View>
          )}

          <Pressable onPress={handleResetProgress} disabled={resetting} style={[styles.actionBtn, styles.actionBtnSecondary]}>
            {resetting
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={styles.actionBtnText}>אפס התקדמות בלבד</Text>}
          </Pressable>

          <Pressable onPress={handleDeleteUser} disabled={deleting} style={[styles.actionBtn, styles.actionBtnDanger]}>
            {deleting
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={styles.actionBtnText}>מחק משתמש</Text>}
          </Pressable>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Pressable onPress={() => Linking.openURL(`mailto:${currentEmail}`)} disabled={!currentEmail}>
              <Text style={[styles.sectionLink, !currentEmail && { opacity: 0.4 }]}>שלח מייל</Text>
            </Pressable>
            <Text style={styles.sectionTitle}>פרטים</Text>
          </View>
          <Text style={styles.dateText}>הצטרף: {formatDateTime(user.created_at)}</Text>
          <Text style={styles.dateText}>כניסה אחרונה לחשבון: {formatDateTime(user.last_sign_in_at)}</Text>
          <Text style={styles.dateText}>אימות אימייל: {formatDateTime(emailConfirmedAt)}</Text>
          <Text style={styles.dateText}>סטטוס Auth: {suspended ? `מושעה עד ${formatDateTime(bannedUntil)}` : 'פעיל'}</Text>
          <Text style={styles.dateText}>פעילות אחרונה: {formatDateTime(user.last_practiced_date)}</Text>
          <Text style={styles.dateText}>עדכון אחרון: {formatDateTime(user.updated_at)}</Text>
          <Text style={styles.dateText}>זמן תרגול כולל: {formatDuration(user.total_time_seconds)}</Text>
          <Text style={styles.dateText}>מזהה: {user.id}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>פירוט פעילות לפי נושאים</Text>
          {topicSummary.length === 0 ? (
            <Text style={styles.emptyHint}>אין עדיין מספיק פעילות לפי נושא</Text>
          ) : topicSummary.map(row => (
            <View key={row.topicId} style={styles.topicInsightRow}>
              <View style={styles.topicInsightInfo}>
                <Text style={styles.topicInsightTitle}>{row.topic ? `${row.topic.icon} ${row.topic.name}` : row.topicId}</Text>
                <Text style={styles.topicInsightMeta}>
                  {row.sessions} סשנים · {row.correct}/{row.total} נכון · {formatDuration(row.time)}
                </Text>
              </View>
              <View style={[
                styles.topicAccuracyBadge,
                { borderColor: row.accuracy >= 70 ? Colors.success + '66' : row.accuracy >= 45 ? Colors.warning + '66' : Colors.dangerGlow },
              ]}>
                <Text style={[
                  styles.topicAccuracyText,
                  { color: row.accuracy >= 70 ? Colors.success : row.accuracy >= 45 ? Colors.warning : Colors.danger },
                ]}>{row.accuracy}%</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>מצבי תרגול בשימוש</Text>
          {modeSummary.length === 0 ? (
            <Text style={styles.emptyHint}>אין עדיין סשנים מתועדים</Text>
          ) : (
            <View style={styles.modeSummaryWrap}>
              {modeSummary.map(([mode, count]) => (
                <View key={mode} style={styles.modeSummaryChip}>
                  <Text style={styles.modeSummaryCount}>{count}</Text>
                  <Text style={styles.modeSummaryText}>{mode}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Pressable onPress={loadAudit} disabled={auditLoading}>
              <Text style={styles.sectionLink}>{auditLoading ? 'טוען...' : 'רענן'}</Text>
            </Pressable>
            <Text style={styles.sectionTitle}>היסטוריית פעולות מנהל</Text>
          </View>
          {auditRows.length === 0 ? (
            <Text style={styles.emptyHint}>אין עדיין פעולות מנהל מתועדות למשתמש זה.</Text>
          ) : auditRows.map(row => (
            <View key={row.id} style={styles.sessionRow}>
              <Text style={styles.sessionMode}>{formatAuditAction(row.action)}</Text>
              <Text style={styles.sessionMeta}>
                {formatDateTime(row.created_at)} · {row.admin_email ?? 'admin'}
              </Text>
              {row.details && Object.keys(row.details).length > 0 ? (
                <Text style={styles.sessionMeta} numberOfLines={3}>
                  {JSON.stringify(row.details)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>סשנים אחרונים ({sessions.length})</Text>
          {sessions.length === 0 ? (
            <Text style={styles.emptyHint}>אין סשנים מתועדים</Text>
          ) : sessions.slice(0, 30).map(session => {
            const topic = topics.find(item => item.id === session.topic_id);
            const score = typeof session.score === 'number' ? `${Math.round(session.score)}%` : '-';
            return (
              <View key={session.id} style={styles.sessionRow}>
                <Text style={styles.sessionMode}>{topic ? `${topic.icon} ${topic.name}` : 'תרגול'} · {session.mode ?? '-'}</Text>
                <Text style={styles.sessionMeta}>
                  {session.correct_answers ?? 0}/{session.total_questions ?? 0} נכון · ציון {score} · {formatDateTime(session.completed_at)}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statChip}>
      <Text style={styles.statChipValue}>{value}</Text>
      <Text style={styles.statChipLabel}>{label}</Text>
    </View>
  );
}

function MiniStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.miniStat}>
      <Text style={styles.miniStatValue}>{value}</Text>
      <Text style={styles.miniStatLabel}>{label}</Text>
    </View>
  );
}

function MiniDetail({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.detailStatCard}>
      <Text style={styles.detailStatValue}>{value}</Text>
      <Text style={styles.detailStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  loadingWrap: { direction: 'ltr', flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'right' },
  statsBar: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', padding: 12, gap: 8 },
  statChip: {
    direction: 'ltr',
    flexGrow: 1,
    minWidth: 96,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 10,
    alignItems: 'center',
  },
  statChipValue: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text },
  statChipLabel: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right' },
  syncBanner: {
    direction: 'ltr',
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.success + '55',
    backgroundColor: Colors.success + '12',
    padding: 12,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  syncBannerError: { borderColor: Colors.dangerGlow, backgroundColor: Colors.dangerLight },
  syncTextWrap: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  syncTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  syncSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right', marginTop: 2 },
  refreshBtn: { borderRadius: Radius.md, backgroundColor: Colors.primary, paddingHorizontal: 14, paddingVertical: 9 },
  refreshText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#fff' },
  controlRow: { direction: 'ltr', flexDirection: 'row-reverse', paddingHorizontal: 12, gap: 8, alignItems: 'center' },
  searchInput: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    color: Colors.text,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FontFamily.regular,
    writingDirection: 'rtl',
  },
  exportBtn: { backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingHorizontal: 16, paddingVertical: 12 },
  exportBtnText: { fontFamily: FontFamily.bold, color: '#fff', fontSize: FontSize.sm },
  sortScroll: { maxHeight: 52, marginTop: 10 },
  sortChips: { direction: 'ltr', flexDirection: 'row-reverse', gap: 8, paddingHorizontal: 12, alignItems: 'center' },
  sortChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  sortChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  sortChipWarning: { backgroundColor: Colors.warning + '22', borderColor: Colors.warning },
  sortChipText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary },
  sortChipTextActive: { color: '#fff' },
  segmentChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.primary + '44',
    backgroundColor: Colors.primary + '12',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  segmentChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  segmentChipText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primaryLight },
  segmentChipTextActive: { color: '#fff' },
  resultCount: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'right',
    paddingHorizontal: 16,
    marginTop: 8,
  },
  list: { padding: 12, gap: 12 },
  emptyWrap: { direction: 'ltr', alignItems: 'center', justifyContent: 'center', padding: 36 },
  emptyIcon: { fontSize: 42, marginBottom: 10 },
  emptyText: { alignSelf: 'stretch',  fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text, textAlign: 'right' },
  emptyHint: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', marginTop: 6 },
  userCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    ...Shadow.sm,
  },
  userCardHeader: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  userAvatarCircle: {
    direction: 'ltr',
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff' },
  userMainInfo: { direction: 'ltr', flex: 1, alignItems: 'flex-end', minWidth: 0 },
  userNameRow: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  userName: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text, textAlign: 'right' },
  suspendedTag: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
    backgroundColor: Colors.danger,
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  premiumTag: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#111827',
    backgroundColor: Colors.warning,
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  userMeta: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right', marginTop: 3 },
  userLevelBadge: { backgroundColor: Colors.primaryLighter, borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 5 },
  userLevelText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary },
  userStats: { direction: 'ltr', flexDirection: 'row-reverse', gap: 8, marginTop: 12 },
  miniStat: { direction: 'ltr', flex: 1, alignItems: 'center', backgroundColor: Colors.surfaceSecondary, borderRadius: Radius.md, padding: 8 },
  miniStatValue: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text },
  miniStatLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary },
  cardFooter: { direction: 'ltr', flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 8 },
  userJoined: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary, textAlign: 'right' },
  perfPill: { borderRadius: Radius.full, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  perfPillText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  detailContent: { padding: 16 },
  backBtn: {
    alignSelf: 'flex-end',
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 12,
  },
  backBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text },
  detailHeader: {
    direction: 'ltr',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    marginBottom: 14,
  },
  detailAvatar: { width: 64, height: 64, borderRadius: 32 },
  detailAvatarText: { fontSize: 28 },
  detailName: { alignSelf: 'stretch',  fontFamily: FontFamily.bold, fontSize: FontSize.xl, color: Colors.text, textAlign: 'right', marginTop: 8 },
  detailSub: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', marginTop: 4 },
  detailStatusRow: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 9 },
  authStatusTag: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, borderRadius: Radius.full, paddingHorizontal: 9, paddingVertical: 4, overflow: 'hidden' },
  authStatusGood: { color: Colors.success, backgroundColor: Colors.success + '18' },
  authStatusWarn: { color: Colors.warning, backgroundColor: Colors.warning + '18' },
  detailGrid: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  detailStatCard: {
    direction: 'ltr',
    width: '31%',
    minWidth: 96,
    flexGrow: 1,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
  },
  detailStatValue: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text },
  detailStatLabel: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right' },
  section: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    marginBottom: 14,
    gap: 10,
  },
  sectionHeader: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text, textAlign: 'right' },
  sectionLink: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary },
  accessStatusCard: {
    direction: 'ltr',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 12,
    alignItems: 'flex-end',
  },
  accessStatusPremium: {
    backgroundColor: Colors.warning + '18',
    borderColor: Colors.warning + '66',
  },
  accessStatusFree: {
    backgroundColor: Colors.surfaceSecondary,
    borderColor: Colors.border,
  },
  accessStatusTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  accessStatusText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'right',
    marginTop: 4,
    lineHeight: 18,
  },
  accessRows: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  accessRowItem: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  accessRowMark: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  accessRowText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  actionBtn: { direction: 'ltr', borderRadius: Radius.lg, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  actionBtnPrimary: { backgroundColor: Colors.primary },
  actionBtnSecondary: { backgroundColor: Colors.textSecondary },
  actionBtnSuccess: { backgroundColor: Colors.success },
  actionBtnWarning: { backgroundColor: Colors.warning },
  actionBtnDanger: { backgroundColor: Colors.danger },
  actionGrid: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  actionGridBtn: { flexGrow: 1, minWidth: 150, paddingHorizontal: 12 },
  fieldLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right' },
  adminInput: {
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    color: Colors.text,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontFamily: FontFamily.regular,
    writingDirection: 'rtl',
  },
  adminNoteInput: { minHeight: 92, textAlignVertical: 'top' },
  targetPicker: { direction: 'ltr', flexDirection: 'row-reverse', gap: 8, paddingVertical: 2 },
  targetChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  targetChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  targetChipText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  targetChipTextActive: { color: '#fff' },
  inlineControlRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 10,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inlineControlTextWrap: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  inlineControlTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  inlineControlSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right', marginTop: 2 },
  statusToggle: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.warning,
    backgroundColor: Colors.warning + '16',
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  statusToggleActive: { borderColor: Colors.success, backgroundColor: Colors.success + '16' },
  statusToggleText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.warning },
  statusToggleTextActive: { color: Colors.success },
  actionBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  topicInsightRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: 10,
  },
  topicInsightInfo: { direction: 'ltr', flex: 1, alignItems: 'flex-end', minWidth: 0 },
  topicInsightTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  topicInsightMeta: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right', marginTop: 3 },
  topicAccuracyBadge: {
    direction: 'ltr',
    minWidth: 58,
    borderRadius: Radius.full,
    borderWidth: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  topicAccuracyText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  modeSummaryWrap: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  modeSummaryChip: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 7,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary + '16',
    borderWidth: 1,
    borderColor: Colors.primary + '44',
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  modeSummaryCount: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primaryLight },
  modeSummaryText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  sessionRow: { backgroundColor: Colors.surfaceSecondary, borderRadius: Radius.md, padding: 10, gap: 4 },
  sessionMode: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  sessionMeta: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right' },
  dateText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right' },
});
