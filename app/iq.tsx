import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/HebrewText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { boardDescription, iqForms as originalForms, type IQForm, type IQItem } from '../data/iqTests';
import { advancedIQForms } from '../data/iqAdvancedForms';
import { editionB } from '../data/iqEditionB';
import { advanceClock, readAttempt, scoreIQ, startAttempt, type IQAttempt } from '../data/iqAttempt';
import { useIQPurchaseStore } from '../store/iqPurchaseStore';
import { useUserStore } from '../store/userStore';
import { useAdminStore } from '../store/adminStore';
import { FontFamily } from '../constants/theme';
import { formatQuestionText } from '../utils/textDirection';
import { createFunnelJourney, trackPremiumFunnel } from '../lib/premiumFunnel';
import { normalizePurchaseReturn } from '../components/purchaseReturn';

const colors = ['#81DCCA', '#F0C17B', '#AFA7FF'];
const icons: React.ComponentProps<typeof Ionicons>['name'][] = [
  'git-network-outline',
  'analytics-outline',
  'cube-outline',
];
const pendingWrites = new Map<string, Promise<void>>();

function Action({
  label,
  onPress,
  secondary,
  disabled,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        secondary && s.secondary,
        (pressed || disabled) && { opacity: 0.55 },
      ]}
    >
      <Text style={[s.action, secondary && s.light]}>{label}</Text>
    </Pressable>
  );
}

function Board({ cells, item }: { cells: number[]; item: IQItem }) {
  const size = item.boardSize ?? 3;
  const axis = Array.from({length:size}, (_,i) => i);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={'לוח. מסומנות ' + boardDescription(cells, size)}
      style={[s.board, item.silhouette && {gap:0}]}
    >
      {axis.map((row) => (
        <View key={row} style={[s.boardRow, item.silhouette && {gap:0}]}>
          {axis.map((col) => (
            <View key={col} style={[s.cell, item.silhouette && {borderWidth:0,backgroundColor:'transparent'}, cells.includes(row * size + col) && s.filled]} />
          ))}
        </View>
      ))}
    </View>
  );
}

const difficultyNames = { foundation: 'בסיס', intermediate: 'ביניים', advanced: 'מתקדם' };

function Prompt({ item }: { item: IQItem }) {
  return (
    <View style={s.group}>
      {item.difficulty && (
        <Text style={s.tag}>
          {item.kind && /[א-ת]/.test(item.kind) ? item.kind : item.skill} · {difficultyNames[item.difficulty]}
        </Text>
      )}
      <Text style={s.question}>{formatQuestionText(item.prompt)}</Text>
      {item.stimulus && (
        <Text accessibilityLabel={'נתונים משמאל לימין. ' + item.stimulus} style={s.series}>
          {item.stimulus.split('\n').map((row) => '\u2066' + row + '\u2069').join('\n')}
        </Text>
      )}
      {item.board && <Board item={item} cells={item.board} />}
      {item.diagrams?.map(({ label, cells }) => (
        <View key={label} style={s.group}>
          <Text style={s.tag}>{label}</Text>
          <Board item={item} cells={cells} />
        </View>
      ))}
    </View>
  );
}

function Clock({ ms }: { ms: number }) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return (
    <Text style={s.time}>
      {'זמן שנותר  \u2066' +
        Math.floor(seconds / 60) +
        ':' +
        String(seconds % 60).padStart(2, '0') +
        '\u2069'}
    </Text>
  );
}

function useAttempt(key: string, form: IQForm) {
  const [attempt, setAttempt] = useState<IQAttempt | null>(null);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const current = useRef<IQAttempt | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    async function load() {
      try {
        await pendingWrites.get(key);
        const saved = readAttempt(await AsyncStorage.getItem(key), form, Date.now());
        if (!cancelled) {
          current.current = saved;
          setAttempt(saved);
        }
      } catch {
        if (!cancelled) setSaveError(true);
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    void load();
    return () => {
      cancelled = true;
      mounted.current = false;
    };
  }, [key, form]);

  const save = (next: IQAttempt) => {
    current.current = next;
    setAttempt(next);
    const previous = pendingWrites.get(key) ?? Promise.resolve();
    const write = previous
      .then(() => AsyncStorage.setItem(key, JSON.stringify(next)))
      .then(() => {
        if (mounted.current) setSaveError(false);
      })
      .catch(() => {
        if (mounted.current) setSaveError(true);
      });
    pendingWrites.set(key, write);
    void write.then(() => {
      if (pendingWrites.get(key) === write) pendingWrites.delete(key);
    });
  };
  return { attempt, current, ready, save, saveError };
}

function AttemptScreen({ form, owner, leave }: { form: IQForm; owner: string; leave: () => void }) {
  const storageKey = 'iq-practice:v' + (form.edition ?? 1) + ':' + owner + ':' + form.id;
  const { attempt, current, ready, save, saveError } = useAttempt(storageKey, form);
  const [now, setNow] = useState(Date.now);
  const [view, setView] = useState<'intro' | 'run' | 'finish' | 'result' | 'review'>('intro');
  const [review, setReview] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const active = attempt?.ended === null;

  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (current.current && time >= current.current.deadline && current.current.ended === null) {
        save(advanceClock(current.current, time));
        setView('result');
      }
    };
    tick();
    const interval = setInterval(tick, 500);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [active, attempt?.started]);

  useLayoutEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [view, attempt?.index, review]);
  const change = (index: number, update: (a: IQAttempt) => IQAttempt) => {
    const a = current.current;
    if (!a || a.ended !== null || a.index !== index) return;
    const timed = advanceClock(a, Date.now());
    if (timed.ended !== null) {
      save(timed);
      setView('result');
    } else save(update(a));
  };
  const begin = () => {
    if (current.current?.ended === null) {
      setView('run');
      return;
    }
    const time = Date.now();
    setNow(time);
    save(startAttempt(form, time));
    setView('run');
  };
  const idx = attempt?.index ?? 0;
  const item = form.items[idx];
  const reviewed = form.items[review];
  const score = scoreIQ(form, attempt?.answers ?? []);
  const back = () => {
    if (view === 'review') setView('result');
    else if (view === 'finish' && active) setView('run');
    else leave();
  };
  return (
    <SafeAreaView style={s.page}>
      <ScrollView ref={scroll} contentContainerStyle={s.wrap}>
        <Action
          label={
            view === 'review'
              ? 'חזרה לתוצאה'
              : view === 'finish' && active
                ? 'חזרה למבחן'
                : 'חזרה למבחנים'
          }
          onPress={back}
          secondary
        />
        <Text accessibilityRole="header" style={s.title}>
          {form.title}
        </Text>
        <Text style={s.tag}>{form.edition === 3 ? 'מדורג ב׳' : form.edition === 2 ? 'מדורג א׳' : 'המבחן המקורי'}</Text>
        {saveError && (
          <Text accessibilityRole="alert" style={s.warning}>
            לא הצלחנו לגשת לשמירה במכשיר. יציאה מהמסך עלולה לאבד את ההתקדמות האחרונה.
          </Text>
        )}
        {view === 'intro' && (
          <>
            <Text style={s.body}>{form.description}</Text>
            <View style={s.panel}>
              <Text style={s.sub}>איך המבחן עובד?</Text>
              <Text style={s.body}>
                {form.items.length} שאלות, {form.minutes} דקות. בכל שאלה בוחרים תשובה אחת. אפשר לדלג
                ולשנות תשובות עד לסיום. כל תשובה נכונה מזכה בנקודה.
              </Text>
              <Text style={s.body}>
                השעון ממשיך לרוץ גם ביציאה מהמסך. בסיום תקבלו פירוט לפי מיומנות ופתרון לכל שאלה.
              </Text>
            </View>
            <View style={s.panel}>
              <Text style={s.tag}>דוגמה פתורה</Text>
              <Text style={s.question}>{formatQuestionText(form.example.prompt)}</Text>
              <Text style={s.body}>{form.example.solution}</Text>
            </View>
            {ready && attempt?.ended != null && (
              <Action label="התוצאה האחרונה שלי" onPress={() => setView('result')} />
            )}
            {ready && attempt?.ended != null && (
              <Text style={s.small}>ניסיון חדש יחליף את התוצאה השמורה של מבחן זה במכשיר.</Text>
            )}
            <Action
              disabled={!ready}
              label={
                !ready
                  ? 'טוענים את ההתקדמות…'
                  : active
                    ? 'המשך המבחן'
                    : attempt
                      ? 'התחלת ניסיון חדש'
                      : 'התחלת המבחן'
              }
              onPress={begin}
            />
          </>
        )}
        {attempt && active && view === 'run' && (
          <>
            <View style={s.inline}>
              <Text style={s.tag}>
                שאלה {idx + 1} מתוך {form.items.length}
              </Text>
              <Clock ms={attempt.deadline - now} />
            </View>
            <View style={s.track}>
              <View style={[s.progress, { width: `${((idx + 1) * 100) / form.items.length}%` }]} />
            </View>
            <View style={s.panel}>
              <Prompt item={item} />
              {item.options.map((option, n) => (
                <Pressable
                  key={n}
                  accessibilityRole="radio"
                  accessibilityLabel={
                    item.optionBoards
                      ? option + '. מסומנות ' + boardDescription(item.optionBoards[n], item.boardSize)
                      : option
                  }
                  accessibilityState={{ checked: attempt.answers[idx] === n }}
                  aria-checked={attempt.answers[idx] === n}
                  style={[s.option, attempt.answers[idx] === n && s.selected]}
                  onPress={() =>
                    change(idx, (a) => ({
                      ...a,
                      answers: a.answers.map((old, j) => (j === idx ? n : old)),
                    }))
                  }
                >
                  <Text style={s.answer}>{formatQuestionText(option)}</Text>
                  {item.optionBoards && <Board item={item} cells={item.optionBoards[n]} />}
                </Pressable>
              ))}
            </View>
            <Action
              label={
                idx === form.items.length - 1
                  ? 'בדיקה לפני סיום'
                  : attempt.answers[idx] === null
                    ? 'דילוג לשאלה הבאה'
                    : 'לשאלה הבאה'
              }
              onPress={() =>
                idx === form.items.length - 1
                  ? setView('finish')
                  : change(idx, (a) => ({ ...a, index: idx + 1 }))
              }
            />
            {idx > 0 && (
              <Action
                label="לשאלה הקודמת"
                secondary
                onPress={() => change(idx, (a) => ({ ...a, index: idx - 1 }))}
              />
            )}
          </>
        )}
        {attempt && active && view === 'finish' && (
          <View style={s.panel}>
            <Text style={s.sub}>לסיים את המבחן?</Text>
            <Text style={s.body}>
              {score.unanswered
                ? 'שאלות ללא תשובה: ' + score.unanswered + '. אפשר לחזור אליהן כל עוד נותר זמן.'
                : 'עניתם על כל השאלות. אפשר להגיש ולקבל את הפתרונות.'}
            </Text>
            <Clock ms={attempt.deadline - now} />
            {score.unanswered > 0 && (
              <Action
                label="לשאלה הראשונה שדילגתי עליה"
                secondary
                onPress={() => {
                  change(idx, (a) => ({ ...a, index: a.answers.indexOf(null) }));
                  if (current.current?.ended === null) setView('run');
                }}
              />
            )}
            <Action
              label="סיום והצגת התוצאה"
              onPress={() => {
                change(idx, (a) => ({
                  ...a,
                  ended: Math.min(a.deadline, Math.max(a.started, Date.now())),
                }));
                setView('result');
              }}
            />
          </View>
        )}
        {attempt?.ended != null && view === 'result' && (
          <>
            <View style={s.panel}>
              <Text style={s.tag}>
                {attempt.ended === attempt.deadline ? 'הזמן הסתיים' : 'המבחן הושלם'}
              </Text>
              <Text style={s.title}>
                {score.correct} מתוך {score.total}
              </Text>
              <Text style={s.body}>תשובות נכונות · {score.unanswered} שאלות ללא מענה</Text>
              <Text style={s.small}>
                זהו ציון תרגול בטופס הזה. טרם נקבעו למבחן נורמות אוכלוסייה לחישוב מנת משכל.
              </Text>
            </View>
            <View style={s.panel}>
              <Text style={s.sub}>תוצאות לפי מיומנות</Text>
              {Object.entries(score.skills).map(([skill, row]) => (
                <Text key={skill} style={s.body}>
                  {skill} · {row.correct} מתוך {row.total}
                </Text>
              ))}
            </View>
            <Action
              label="מעבר על התשובות והפתרונות"
              onPress={() => {
                setReview(0);
                setView('review');
              }}
            />
            <Action label="חזרה לפרטי המבחן" secondary onPress={() => setView('intro')} />
          </>
        )}
        {attempt?.ended != null && view === 'review' && (
          <View style={s.panel}>
            <Text style={s.tag}>
              פתרון לשאלה {review + 1} מתוך {form.items.length}
            </Text>
            <Prompt item={reviewed} />
            <Text style={s.body}>
              התשובה שלך · {reviewed.options[attempt.answers[review] ?? -1] ?? 'לא נענתה'}
            </Text>
            {reviewed.optionBoards && attempt.answers[review] != null && (
              <Board item={reviewed} cells={reviewed.optionBoards[attempt.answers[review]!]} />
            )}
            <Text style={s.answer}>התשובה הנכונה · {reviewed.options[reviewed.answer]}</Text>
            {reviewed.optionBoards && <Board item={reviewed} cells={reviewed.optionBoards[reviewed.answer]} />}
            <Text style={s.body}>{formatQuestionText(reviewed.explanation)}</Text>
            <Action
              label={review === form.items.length - 1 ? 'חזרה לתוצאה' : 'לפתרון הבא'}
              onPress={() =>
                review === form.items.length - 1 ? setView('result') : setReview(review + 1)
              }
            />
            {review > 0 && (
              <Action secondary label="לפתרון הקודם" onPress={() => setReview(review - 1)} />
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function IQScreen() {
  const params = useLocalSearchParams<{ plan?: string; journey?: string; returned?: string }>();
  const intent = normalizePurchaseReturn({ ...params, redirect: 'iq', source: '/iq' });
  const journey = useRef(intent?.journey || createFunnelJourney()).current;
  const [selected, setSelected] = useState<IQForm | null>(null);
  const [restoreMessage, setRestoreMessage] = useState('');
  const [preview, setPreview] = useState<IQForm | null>(null);
  const { userId, isPremium, isGuest } = useUserStore();
  const isAdmin = useAdminStore((state) => state.isAdmin);
  const store = useIQPurchaseStore();
  const seen = useRef('');
  useEffect(() => {
    const audience = isGuest || !userId ? 'guest' : userId;
    if (seen.current === audience) return;
    seen.current = audience;
    trackPremiumFunnel(journey, 'iq_view', '/iq');
    if (params.returned === '1') trackPremiumFunnel(journey, 'auth_return', '/iq', intent?.plan);
  }, [userId, isGuest, journey, params.returned, intent?.plan]);
  const priceState = useRef('');
  useEffect(() => {
    const state = Object.keys(store.products).length ? 'prices_ready' : store.error && !store.isLoading ? 'prices_failed' : '';
    if (state && priceState.current !== state) { priceState.current = state; trackPremiumFunnel(journey, state, '/iq'); }
  }, [store.products, store.error, store.isLoading, journey]);
  useEffect(() => {
    const refresh = () => {
      const purchases = useIQPurchaseStore.getState();
      if (!purchases.isPurchasing && !purchases.isRestoring) {
        void purchases.loadProducts();
        void purchases.refreshEntitlements();
      }
    };
    refresh();
    setRestoreMessage('');
    setSelected(null);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [userId, isGuest]);
  const owns = (form: IQForm) =>
    isPremium || isAdmin || (!!userId && store.ownerId === userId && store.ownedTests.includes(form.id));
  if (selected && owns(selected))
    return (
      <AttemptScreen
        key={userId + ':' + selected.id + ':' + (selected.edition ?? 1)}
        owner={userId || 'guest'}
        form={selected}
        leave={() => setSelected(null)}
      />
    );
  const busy = store.isPurchasing || store.isRestoring;
  const signIn = (plan = '', mode = 'login') => {
    trackPremiumFunnel(journey, 'auth_required', '/iq', plan);
    router.push({ pathname: '/auth', params: { mode, redirect: 'iq', plan, journey, source: '/iq' } });
  };
  return (
    <SafeAreaView style={s.page}>
      <ScrollView contentContainerStyle={s.wrap}>
        <Action
          label="חזרה למסך הבית"
          secondary
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        />
        <Text accessibilityRole="header" style={s.title}>
          מבחני אייקיו לתרגול
        </Text>
        <Text style={s.body}>
          בכל תחום שני מבחנים מדורגים בני 24 שאלות בשלוש רמות קושי ומבחן מקורי בן 18 שאלות.
          רכישה חד־פעמית פותחת את שלוש המהדורות באותו תחום. בפרימיום כל התחומים פתוחים.
        </Text>
        <Text style={s.small}>
          הציון משקף את מספר התשובות הנכונות. למבחנים טרם נקבעו נורמות אוכלוסייה.
        </Text>
        {params.returned === '1' && !isGuest && userId && <Text accessibilityLiveRegion="polite" style={s.tag}>החשבון מוכן. התחום שבחרת מסומן למטה; רכישה דורשת אישור נוסף בחנות.</Text>}
        {advancedIQForms.map((form, i) => {
          const nextForm = editionB.find((entry) => entry.id === form.id)!;
          const unlocked = owns(form);
          const product = store.products[form.id];
          const needsLogin = !userId || isGuest;
          const canPurchase = !!product && store.ownerId === userId && store.purchasableTests.includes(form.id);
          return (
            <View key={form.id} style={[s.panel, { borderTopColor: colors[i], borderTopWidth: 3 }, intent?.plan === form.id && { borderColor: colors[i], borderWidth: 2 }]}>
              <Ionicons name={icons[i]} size={28} color={colors[i]} importantForAccessibility="no" />
              <Text style={s.sub}>{form.title}</Text>
              {intent?.plan === form.id && <Text style={s.tag}>התחום שבחרת</Text>}
              <Text style={s.body}>{nextForm.description}</Text>
              <Text style={s.tag}>
                66 שאלות בשלוש מהדורות · {form.minutes} דקות לכל מבחן
              </Text>
              {!unlocked && product && <Text style={s.price}>{product.priceString} · תשלום חד־פעמי</Text>}
              {!unlocked && <Text style={s.small}>גישה לשלוש המהדורות בתחום הזה, ללא חידוש אוטומטי. המחיר הסופי והאישור יוצגו בחנות.</Text>}
              {!unlocked && (
                <Action
                  secondary
                  label={preview === form ? 'סגירת הדוגמה' : 'הצגת דוגמה פתורה'}
                  onPress={() => setPreview(preview === form ? null : form)}
                />
              )}
              {!unlocked && preview === form && (
                <View style={s.group}>
                  <Text style={s.question}>{formatQuestionText(form.example.prompt)}</Text>
                  <Text style={s.body}>{form.example.solution}</Text>
                </View>
              )}
              {unlocked ? (
                <>
                  <Action label="מדורג ב׳ · 24 שאלות חדשות" onPress={() => setSelected(nextForm)} />
                  <Action secondary label="מדורג א׳ · 24 שאלות" onPress={() => setSelected(form)} />
                  <Action secondary label="למבחן המקורי · 18 שאלות" onPress={() => setSelected(originalForms.find((original) => original.id === form.id)!)} />
                </>
              ) : (
                <Action
                  label={
                    store.isLoading && !product
                      ? 'מחיר החנות בטעינה…'
                      : product && needsLogin
                        ? 'יצירת חשבון והמשך · ' + product.priceString
                      : !canPurchase || !product
                        ? 'הרכישה אינה זמינה בחנות כרגע'
                        : 'רכישת המבחן בלבד · ' + product.priceString
                  }
                  disabled={busy || !product || (!needsLogin && !canPurchase)}
                  onPress={() => {
                    setRestoreMessage('');
                    trackPremiumFunnel(journey, 'plan_select', '/iq', form.id);
                    if (!userId || isGuest) signIn(form.id, 'register');
                    else void store.purchase(form.id);
                  }}
                />
              )}
            </View>
          );
        })}
        {(isGuest || !userId) && <Text style={s.small}>אפשר לצפות במחירים ובדוגמאות בלי חשבון. ההרשמה חינמית ולא מחייבת רכישה.</Text>}
        {!isPremium && !isAdmin && (
          <Action
            label="לכל המבחנים עם פרימיום"
            onPress={() => router.push({ pathname: '/paywall', params: { source: '/iq' } })}
          />
        )}
        <Action
          secondary
          label={store.isRestoring ? 'משחזרים רכישות…' : 'שחזור רכישות'}
          disabled={busy}
          onPress={async () => {
            setRestoreMessage('');
            if (!userId || isGuest) {
              signIn();
              return;
            }
            const result = await store.restore();
            if (!result.cancelled && useUserStore.getState().userId === userId) {
              setRestoreMessage(
                result.success
                  ? 'בדיקת הרכישות הסתיימה. הגישה למבחנים מוצגת למעלה.'
                  : result.error || 'לא הצלחנו לשחזר את הרכישות. אפשר לנסות שוב.',
              );
            }
          }}
        />
        <Text style={s.small}>לשחזור יש להשתמש בחשבון האפליקציה שבו רכשת ובאותו חשבון חנות. אין צורך לרכוש שוב.</Text>
        {store.error && ((!isPremium && !isAdmin) || store.isRestoring) && (
          <Text accessibilityRole="alert" style={s.warning}>
            {store.error}
          </Text>
        )}
        {!!restoreMessage && (!store.error || isPremium || isAdmin) && (
          <Text accessibilityLiveRegion="polite" style={s.body}>
            {restoreMessage}
          </Text>
        )}
        {!isPremium && !isAdmin && (
          <Action
            secondary
            label="רענון מחירים וגישה"
            disabled={busy || store.isLoading}
            onPress={() => {
              void store.loadProducts();
              void store.refreshEntitlements();
            }}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const baseText = {
  textAlign: 'right',
  writingDirection: 'rtl',
  fontFamily: FontFamily.regular,
} as const;
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#101624', direction: 'rtl' },
  wrap: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    padding: 20,
    paddingBottom: 48,
    gap: 14,
    direction: 'rtl',
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  title: { ...baseText, fontFamily: FontFamily.heading, fontSize: 32, lineHeight: 44, color: '#F9F6EE' },
  sub: { ...baseText, fontFamily: FontFamily.bold, fontSize: 22, color: '#F9F6EE' },
  body: { ...baseText, fontSize: 16, lineHeight: 26, color: '#D9DEEB' },
  small: { ...baseText, fontSize: 14, lineHeight: 22, color: '#B7C3D4' },
  price: { ...baseText, fontFamily: FontFamily.bold, fontSize: 21, lineHeight: 31, color: '#C2F1E5' },
  tag: { ...baseText, fontFamily: FontFamily.bold, fontSize: 14, color: '#A6DBD3' },
  time: {
    ...baseText,
    fontFamily: FontFamily.medium,
    fontSize: 15,
    color: '#FFE4AF',
    fontVariant: ['tabular-nums'],
  },
  panel: {
    direction: 'rtl',
    backgroundColor: '#192235',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#39445A',
    gap: 12,
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#A9E7DA',
    paddingVertical: 11,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#536379' },
  action: { ...baseText, fontFamily: FontFamily.bold, fontSize: 16, color: '#142C29' },
  light: { color: '#E4EDF4' },
  warning: { ...baseText, color: '#FFD5AA', fontSize: 15 },
  group: { gap: 10 },
  question: {
    ...baseText,
    color: '#F6F8FC',
    fontFamily: FontFamily.medium,
    fontSize: 19,
    lineHeight: 30,
  },
  series: {
    writingDirection: 'ltr',
    textAlign: 'right',
    fontSize: 22,
    lineHeight: 32,
    color: '#F9DBA1',
    fontVariant: ['tabular-nums'],
  },
  board: {
    direction: 'ltr',
    gap: 3,
    alignSelf: 'flex-start',
    padding: 4,
    backgroundColor: '#F2F6FA',
    borderRadius: 4,
  },
  boardRow: { direction: 'ltr', flexDirection: 'row', gap: 3 },
  cell: { width: 18, height: 18, borderColor: '#8393A5', borderWidth: 1, backgroundColor: '#fff' },
  filled: { backgroundColor: '#12293B', borderColor: '#12293B' },
  option: {
    gap: 8,
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#51617A',
    padding: 11,
    borderRadius: 10,
  },
  selected: { borderColor: '#9AE7D3', backgroundColor: '#23483E', borderWidth: 2 },
  answer: { ...baseText, color: '#F1FAFA', fontSize: 16, fontFamily: FontFamily.medium },
  track: { height: 5, borderRadius: 4, backgroundColor: '#394458' },
  progress: { backgroundColor: '#86DEC5', height: 5, borderRadius: 4 },
});
