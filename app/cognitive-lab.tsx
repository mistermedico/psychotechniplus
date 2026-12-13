import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from "../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from '../utils/haptics';
import { AdBanner } from '../components/AdBanner';
import { PerformanceAccessCard } from '../components/PerformanceAccessCard';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../constants/theme';
import { useAdminStore } from '../store/adminStore';
import { useUserStore } from '../store/userStore';
import { showInterstitialAfterSession } from '../lib/ads';
import { canAccessPerformanceModule } from '../lib/performanceAccess';
import { secondsLeft } from '../utils/trainingEngine';
import { useSpecialTrainingReport } from '../hooks/useSpecialTrainingReport';
import { makeAdaptiveSequence, nextSequenceProgress, type SequenceProgress } from '../data/cognitiveSequence';
import { LAB_SYMBOLS, LAB_COLORS, generateMemory, generateSpatial, generatePressure, generateScanning, generateSwitch, generateCoding, generateReaction, generateInhibition, generateDual } from '../data/cognitiveGenerators';
import {AdvancedLabGame} from '../components/AdvancedLabGame';
import {ADVANCED_LAB_IDS,type AdvancedLabId} from '../data/advancedLab';

type GameId = 'memory' | 'reaction' | 'pressure' | 'switching' | 'coding' | 'sequence' | 'scanning' | 'spatial' | 'inhibition' | 'dual' | AdvancedLabId;
type Phase = 'menu' | 'intro' | 'memorize' | 'play' | 'result';

const GAMES: Record<GameId, { title: string; subtitle: string; icon: string; color: string; seconds: number }> = {
  memory: { title: 'זיכרון עבודה', subtitle: 'זכור רצף סמלים ושחזר אותו בדיוק', icon: '🧠', color: Colors.cyan, seconds: 35 },
  reaction: { title: 'זריזות תגובה', subtitle: 'זהה במהירות את הסמל החריג', icon: '⚡', color: Colors.warning, seconds: 30 },
  pressure: { title: 'דיוק תחת לחץ', subtitle: 'פתור כמה שיותר השוואות לפני שהזמן נגמר', icon: '⏱️', color: Colors.danger, seconds: 45 },
  switching: { title: 'גמישות מחשבתית', subtitle: 'החלף במהירות בין כללי מיון משתנים', icon: '🔁', color: '#9B8CFF', seconds: 40 },
  coding: { title: 'קידוד סמלים', subtitle: 'המר במהירות סמלים למספרים לפי המקרא', icon: '⌘', color: '#46C2FF', seconds: 45 },
  sequence: { title: 'השלמת רצפים', subtitle: 'זהה את החוק ובחר את המספר הבא', icon: '∑', color: '#F7B955', seconds: 45 },
  scanning: { title: 'סריקה חזותית', subtitle: 'ספור במהירות כמה פעמים מופיע סמל המטרה', icon: '⌕', color: '#64D8A5', seconds: 40 },
  spatial: { title: 'זיכרון מרחבי', subtitle: 'זכור את מיקום המשבצות המוארות ושחזר אותו', icon: '🧩', color: '#47D7AC', seconds: 45 },
  inhibition: { title: 'בקרת קשב', subtitle: 'פעל לפי משמעות המילה והתעלם מהצבע המטעה', icon: '🎯', color: '#FF78A8', seconds: 40 },
  dual: { title: 'קשב מפוצל', subtitle: 'עקוב אחר מספר וסמל במקביל תחת מגבלת זמן', icon: '🛰️', color: '#58B8FF', seconds: 50 },
  'reverse-memory':{title:'זיכרון הפוך',subtitle:'שחזור רצף ספרות, צבעים או מיקומים מהסוף להתחלה',icon:'↩',color:'#81D8BF',seconds:0},
  'n-back':{title:'N-Back',subtitle:'השוואת הסמל הנוכחי לסמל שהופיע קודם, בארבע רמות',icon:'↶',color:'#B8A0FF',seconds:0},
  'go-no-go':{title:'Go/No-Go',subtitle:'תגובה למטרה ועצירת תגובה למסיח, עם כללים מתחלפים',icon:'◉',color:'#FFB884',seconds:0},
};
const SYMBOLS = LAB_SYMBOLS;
const COLORS = LAB_COLORS;
const INSTRUCTIONS: Record<GameId, string> = {
  memory: 'הרצף מוצג משמאל לימין ונעלם. לחץ על הסמלים באותו הסדר; מותר לבחור באותו סמל יותר מפעם אחת.',
  reaction: 'בכל לוח יש סמל אחד שונה. לחץ עליו כדי לעבור ללוח הבא.',
  pressure: 'בדוק את החשבון ובחר כן רק אם שני צדי השוויון שווים. שים לב לסוגריים ולסדר הפעולות.',
  switching: 'קרא את הכלל בכל סבב מחדש. בחר כן אם המספר עומד בכלל המוצג, ואחרת בחר לא.',
  coding: 'המקרא משתנה בכל סבב. מצא בו את הסמל הגדול ובחר את המספר שמופיע מתחתיו.',
  sequence: 'קרא את המספרים משמאל לימין והיעזר בכלל שמתחת להוראה. בחר את האיבר הבא.',
  scanning: 'ספור רק את סמל המטרה בתוך הלוח, בלי לכלול את הסמל שמופיע בהוראה.',
  spatial: 'זכור את המשבצות המוארות. כשהן יכבו, סמן את כולן; סדר הבחירה אינו משנה.',
  inhibition: 'בחר את שם הצבע שכתוב במילה, גם כשהדיו מופיע בצבע אחר.',
  dual: 'בחר כן רק כששני התנאים מתקיימים יחד: המספר לפחות 5, והסמל מלא ולא חלול.',
  'reverse-memory':'שחזרו בסדר הפוך. בחרו רמה כדי להתחיל.',
  'n-back':'השוו לסמל קודם לפי המרחק המוצג. בחרו רמה כדי להתחיל.',
  'go-no-go':'הגיבו רק כשמתקיים הכלל. בחרו רמה כדי להתחיל.',
};
function makeMemorySequence(level=1) { return generateMemory(level); }
const makeReactionRound = generateReaction;
function makePressureRound() { return generatePressure(1); }
function makeSwitchRound() { return generateSwitch(1); }
function makeSpatialRound() { return generateSpatial(1); }
const makeInhibitionRound = generateInhibition;
const makeDualRound = generateDual;
function makeCodingRound() { return generateCoding(1); }
function makeSequenceRound() { return makeAdaptiveSequence(1); }
function makeScanningRound() { return generateScanning(1); }

export default function CognitiveLab() {
  const insets = useSafeAreaInsets();
  const {width,height}=useWindowDimensions();
  const compact=width<390||height<720;
  const { isPremium } = useUserStore();
  const { isAdmin } = useAdminStore();
  const [game, setGame] = useState<GameId>('memory');
  const [phase, setPhase] = useState<Phase>('menu');
  const [remaining, setRemaining] = useState(0);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const startedAt = useRef(0);
  const [paused, setPaused] = useState(false);
  const pausedAt = useRef<number | null>(null);
  const pausedDuration = useRef(0);
  const foreground = useRef(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const mounted = useRef(true);
  const attemptToken = useRef(0);
  const [memorySequence, setMemorySequence] = useState<string[]>([]);
  const [memoryInput, setMemoryInput] = useState<string[]>([]);
  const [reactionRound, setReactionRound] = useState(makeReactionRound);
  const [pressureRound, setPressureRound] = useState(makePressureRound);
  const [switchRound, setSwitchRound] = useState(makeSwitchRound);
  const [spatialSequence, setSpatialSequence] = useState<number[]>(makeSpatialRound);
  const [spatialInput, setSpatialInput] = useState<number[]>([]);
  const [inhibitionRound, setInhibitionRound] = useState(makeInhibitionRound);
  const [dualRound, setDualRound] = useState(makeDualRound);
  const [codingRound, setCodingRound] = useState(makeCodingRound);
  const [sequenceRound, setSequenceRound] = useState(makeSequenceRound);
  const sequenceProgress=useRef<SequenceProgress>({level:1,streak:0});
  const domainProgress=useRef<SequenceProgress>({level:1,streak:0});
  const [domainLevel,setDomainLevel]=useState(1);
  const advanceDomain=(correct:boolean)=>{domainProgress.current=nextSequenceProgress(domainProgress.current,correct);setDomainLevel(domainProgress.current.level);return domainProgress.current.level;};
  const [scanningRound, setScanningRound] = useState(makeScanningRound);
  const finishingRef = useRef(false);
  const clockDeadline = useRef(0);
  const phaseRef = useRef<Phase>('menu');
  const attemptCounts = useRef({ score: 0, attempts: 0 });
  const responseTimes = useRef<number[]>([]);
  const memoryInputRef=useRef<string[]>([]);
  const spatialInputRef=useRef<number[]>([]);
  const stimulusAt = useRef(0);
  const presentedReactionRound = useRef<typeof reactionRound | null>(null);
  const specialReport = useSpecialTrainingReport('cognitive');
  const { begin: beginReport, save: saveReport } = specialReport;
  const answerLockedRef = useRef(false);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answerUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealDeadline = useRef(0);

  const config = GAMES[game];
  const accuracy = attempts > 0 ? Math.round((score / attempts) * 100) : 0;
  const recommendation = attempts === 0
    ? 'לא נרשמו תשובות באימון הזה. קרא שוב את ההוראות ונסה סבב קצר בקצב נוח.'
    : accuracy < 80
      ? 'בסבב הבא האט מעט ובדוק את הכלל לפני כל תשובה. נסה לשפר קודם את הדיוק.'
      : 'הדיוק שלך בסבב הזה גבוה. נסה לשמור עליו תוך הגדלה הדרגתית של מספר הניסיונות.';

  useLayoutEffect(() => {
    if (game !== 'reaction' || phase !== 'play' || paused || !foreground.current || finishingRef.current) return;
    if (presentedReactionRound.current !== reactionRound) {
      // Start at the committed board, not when its state update was queued.
      // Resuming the same board preserves its already accumulated active time.
      presentedReactionRound.current = reactionRound;
      stimulusAt.current = Date.now();
    }
  }, [game, phase, paused, reactionRound]);

  const scheduleReveal = useCallback((delay: number) => {
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    revealDeadline.current = Date.now() + delay;
    revealTimerRef.current = setTimeout(() => {
      if (mounted.current && foreground.current && pausedAt.current === null && !finishingRef.current && phaseRef.current === 'memorize' && Date.now() < clockDeadline.current) {
        phaseRef.current = 'play';
        setPhase('play');
      }
    }, delay);
  }, []);

  const finish = useCallback(async () => {
    if (!mounted.current || finishingRef.current || !foreground.current || pausedAt.current !== null || (phaseRef.current !== 'play' && phaseRef.current !== 'memorize')) return;
    finishingRef.current = true;
    answerLockedRef.current = true;
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    if (answerUnlockTimerRef.current) clearTimeout(answerUnlockTimerRef.current);
    phaseRef.current = 'result';
    setPhase('result');
    const {score: actualScore, attempts: actualAttempts} = attemptCounts.current;
    void saveReport({title: config.title, total: actualAttempts, correct: actualScore, skipped: 0, score: actualAttempts ? Math.round(actualScore/actualAttempts*100) : null, durationMs: Math.max(0,Math.min(config.seconds*1000,Date.now()-startedAt.current-pausedDuration.current))});
    if (!isPremium && !isAdmin) showInterstitialAfterSession().catch(() => null);
  }, [config.title, config.seconds, isAdmin, isPremium, saveReport]);

  useEffect(() => {
    if (phase !== 'play' && phase !== 'memorize') return;
    const tick = () => {
      if (!foreground.current || pausedAt.current !== null) return;
      const left = secondsLeft(clockDeadline.current, Date.now());
      setRemaining(left);
      if (left === 0) void finish();
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [phase, finish]);
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener('change', state => {
      foreground.current = state === 'active';
      if (state !== 'active' && pausedAt.current === null && (phaseRef.current === 'play' || phaseRef.current === 'memorize')) {
        pausedAt.current = Date.now();
        setRemaining(secondsLeft(clockDeadline.current, pausedAt.current));
        setPaused(true);
        if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      }
    });
    return () => {
      mounted.current = false;
      phaseRef.current = 'menu';
      attemptToken.current++;
      sub.remove();
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      if (answerUnlockTimerRef.current) clearTimeout(answerUnlockTimerRef.current);
    };
  }, []);

  const resume = () => {
    if (!mounted.current || !foreground.current || pausedAt.current === null) return;
    const pauseStart = pausedAt.current;
    const elapsed = Math.max(0, Date.now() - pauseStart);
    clockDeadline.current += elapsed;
    stimulusAt.current += elapsed;
    pausedDuration.current += elapsed;
    pausedAt.current = null;
    setPaused(false);
    if (phaseRef.current === 'memorize') scheduleReveal(Math.max(0, revealDeadline.current - pauseStart));
    setRemaining(secondsLeft(clockDeadline.current, Date.now()));
    if (Date.now() >= clockDeadline.current) void finish();
  };

  const recordTrial = (correct:boolean) => {
    attemptCounts.current.attempts++;
    if(correct) attemptCounts.current.score++;
    Haptics.selectionAsync();
    setAttempts(attemptCounts.current.attempts); setScore(attemptCounts.current.score);
    if (game === 'reaction') responseTimes.current.push(Math.max(0,Date.now()-stimulusAt.current));
  };
  const acceptSingleAnswer = (correct: boolean, advance: () => void) => {
    if (!mounted.current || !foreground.current || pausedAt.current !== null || answerLockedRef.current || finishingRef.current || phaseRef.current !== 'play' || Date.now() >= clockDeadline.current) return;
    answerLockedRef.current = true;
    recordTrial(correct);
    advance();
    if (answerUnlockTimerRef.current) clearTimeout(answerUnlockTimerRef.current);
    answerUnlockTimerRef.current = setTimeout(() => { answerLockedRef.current = false; }, 120);
  };

  const start = () => {
    if (!mounted.current || !foreground.current || phaseRef.current==='play'||phaseRef.current==='memorize') return;
    if (!canAccessPerformanceModule('lab', game, useUserStore.getState().isPremium, useAdminStore.getState().isAdmin)) {
      router.push({ pathname: '/performance-plan', params: { area: 'lab', module: game } });
      return;
    }
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    if (answerUnlockTimerRef.current) clearTimeout(answerUnlockTimerRef.current);
    answerLockedRef.current = false;
    finishingRef.current = false;
    attemptToken.current++;
    pausedAt.current = null;
    pausedDuration.current = 0;
    presentedReactionRound.current = null;
    setPaused(false);
    beginReport();
    startedAt.current = Date.now();
    clockDeadline.current = Date.now() + config.seconds*1000;
    attemptCounts.current = {score:0,attempts:0};
    sequenceProgress.current={level:1,streak:0};
    domainProgress.current={level:1,streak:0};setDomainLevel(1);
    responseTimes.current = []; memoryInputRef.current=[]; spatialInputRef.current=[]; stimulusAt.current = Date.now();
    phaseRef.current = game === 'memory' || game === 'spatial' ? 'memorize' : 'play';
    setScore(0); setAttempts(0); setMemoryInput([]); setRemaining(config.seconds);
    if (game === 'memory') {
      setMemorySequence(makeMemorySequence(1));
      setPhase('memorize');
      scheduleReveal(2400);
    } else if (game === 'spatial') {
      setSpatialSequence(makeSpatialRound()); setSpatialInput([]); setPhase('memorize');
      scheduleReveal(2200);
    } else {
      setReactionRound(makeReactionRound()); setPressureRound(makePressureRound()); setSwitchRound(makeSwitchRound());
      setInhibitionRound(makeInhibitionRound()); setDualRound(makeDualRound()); setCodingRound(makeCodingRound());
      setSequenceRound(makeSequenceRound()); setScanningRound(makeScanningRound()); setPhase('play');
    }
  };

  const chooseMemory = (symbol: string) => {
    if (!mounted.current || !foreground.current || pausedAt.current !== null || finishingRef.current || phaseRef.current !== 'play' || Date.now() >= clockDeadline.current) return;
    const next = [...memoryInputRef.current, symbol];
    memoryInputRef.current=next;
    setMemoryInput(next);
    if (next.length < memorySequence.length) return;
    const correct = next.every((item, index) => item === memorySequence[index]);
    phaseRef.current = 'memorize';
    recordTrial(correct);
    const nextLevel = advanceDomain(correct);
    memoryInputRef.current=[];
    setMemoryInput([]); setMemorySequence(makeMemorySequence(nextLevel)); setPhase('memorize');
    scheduleReveal(1600);
  };
  const chooseReaction = (index: number) => {
    if (!mounted.current || !foreground.current || pausedAt.current !== null || finishingRef.current || phaseRef.current !== 'play' || Date.now() >= clockDeadline.current || presentedReactionRound.current !== reactionRound) return;
    // Consume this exact board synchronously. Repeated/stale events from it
    // cannot count again, while the next committed board is immediately ready.
    presentedReactionRound.current = null;
    recordTrial(index === reactionRound.oddIndex);
    setReactionRound(makeReactionRound());
  };
  const choosePressure = (answer: boolean) => {
    const correct=answer===pressureRound.correct;
    acceptSingleAnswer(correct,()=>setPressureRound(generatePressure(advanceDomain(correct))));
  };
  const chooseSwitch = (answer: boolean) => {
    const correct=answer===switchRound.correct;
    acceptSingleAnswer(correct,()=>setSwitchRound(generateSwitch(advanceDomain(correct))));
  };
  const chooseSpatial = (index: number) => {
    if (!mounted.current || !foreground.current || pausedAt.current !== null || finishingRef.current || phaseRef.current !== 'play' || Date.now() >= clockDeadline.current || spatialInputRef.current.includes(index)) return;
    const next = [...spatialInputRef.current, index];
    spatialInputRef.current=next;
    setSpatialInput(next);
    if (next.length < spatialSequence.length) return;
    phaseRef.current = 'memorize';
    const correct=next.every(item => spatialSequence.includes(item));
    recordTrial(correct);
    const nextLevel=advanceDomain(correct);
    spatialInputRef.current=[];
    setSpatialSequence(generateSpatial(nextLevel)); setSpatialInput([]); setPhase('memorize');
    scheduleReveal(1500);
  };
  const chooseInhibition = (colorName: string) => {
    acceptSingleAnswer(colorName === inhibitionRound.word.name, () => setInhibitionRound(makeInhibitionRound()));
  };
  const chooseDual = (answer: boolean) => {
    acceptSingleAnswer(answer === dualRound.correct, () => setDualRound(makeDualRound()));
  };
  const chooseCoding = (answer: number) => {const correct=answer===codingRound.correct;acceptSingleAnswer(correct,()=>setCodingRound(generateCoding(advanceDomain(correct))));};
  const chooseSequence = (answer: number) => {
    const correct=answer===sequenceRound.correct;
    acceptSingleAnswer(correct,()=>{
      sequenceProgress.current=nextSequenceProgress(sequenceProgress.current,correct);
      setSequenceRound(makeAdaptiveSequence(sequenceProgress.current.level));
    });
  };
  const chooseScanning = (answer: number) => {const correct=answer===scanningRound.count;acceptSingleAnswer(correct,()=>setScanningRound(generateScanning(advanceDomain(correct))));};

  const openGame = (id: GameId) => {
    if (!canAccessPerformanceModule('lab', id, isPremium, isAdmin)) {
      router.push({ pathname: '/performance-plan', params: { area: 'lab', module: id } });
      return;
    }
    phaseRef.current = 'intro';
    setGame(id); setPhase('intro'); Haptics.selectionAsync();
  };
  const showMenu = () => { phaseRef.current = 'menu'; setPhase('menu'); };
  const leave = () => {
    if (phaseRef.current === 'play' || phaseRef.current === 'memorize') {
      const token = attemptToken.current;
      const confirmLeave = () => {
        if (!mounted.current || token !== attemptToken.current || (phaseRef.current !== 'play' && phaseRef.current !== 'memorize')) return;
        if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
        if (answerUnlockTimerRef.current) clearTimeout(answerUnlockTimerRef.current);
        answerLockedRef.current = false;
        phaseRef.current='menu';
        clockDeadline.current=0;
        pausedAt.current=null;
        setPaused(false);
        setPhase('menu');
      };
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        if (window.confirm('לצאת מהאימון? התוצאה הנוכחית לא תישמר.')) confirmLeave();
        return;
      }
      Alert.alert('לצאת מהאימון?', 'התוצאה הנוכחית לא תישמר.', [
        { text: 'המשך אימון', style: 'cancel' },
        { text: 'יציאה', style: 'destructive', onPress: confirmLeave },
      ]);
    } else if (phaseRef.current === 'menu') router.back(); else showMenu();
  };

  if(phase!=='menu'&&ADVANCED_LAB_IDS.includes(game as AdvancedLabId))return <LinearGradient colors={['#080A12','#11152B']} style={styles.root}><SafeAreaView style={styles.safe}><AdvancedLabGame game={game as AdvancedLabId} onExit={showMenu}/></SafeAreaView></LinearGradient>;

  return (
    <LinearGradient colors={['#080A12', '#11152B']} style={styles.root}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel="חזרה" style={styles.iconButton}><Text style={styles.iconButtonText}>×</Text></Pressable>
          <View style={styles.headerCopy}><Text style={styles.eyebrow}>מעבדת ביצועים</Text><Text style={styles.headerTitle}>{phase === 'menu' ? 'מיומנויות פסיכוטכניות' : config.title}</Text></View>
          <View style={styles.headerSpacer} />
        </View>

        {phase === 'menu' ? (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 48 }]} showsVerticalScrollIndicator={false}>
            <Text style={styles.lead}>אימונים קצרים למדידת זיכרון, קשב, גמישות מחשבתית, מהירות תגובה ודיוק תחת לחץ.</Text>
            <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="lab-menu" />
            {!isPremium && !isAdmin && <PerformanceAccessCard area="lab" compact />}
            {(Object.keys(GAMES) as GameId[]).map(id => {
              const item = GAMES[id];
              const free = canAccessPerformanceModule('lab', id, false, false);
              const accessible = canAccessPerformanceModule('lab', id, isPremium, isAdmin);
              return <Pressable key={id} onPress={() => openGame(id)} style={({ pressed }) => [styles.gameCard, pressed && styles.pressed]}>
                <View style={[styles.gameIcon, { backgroundColor: `${item.color}22`, borderColor: `${item.color}66` }]}><Text style={styles.gameIconText}>{item.icon}</Text></View>
                <View style={styles.gameCopy}><Text style={styles.gameTitle}>{item.title}</Text><Text style={styles.gameSubtitle}>{item.subtitle}</Text><Text style={[styles.gameMeta, { color: item.color }]}>{item.seconds?`${item.seconds} שניות`:'4 רמות · מדדים נפרדים'} · {free ? 'חינמי' : 'למנויי פרימיום'}</Text></View>
                {!accessible ? <View style={styles.lockBadge}><Text style={styles.lockText}>פרימיום</Text></View> : null}
                <Text style={styles.chevron}>‹</Text>
              </Pressable>;
            })}
          </ScrollView>
        ) : phase === 'intro' ? (
          <ScrollView contentContainerStyle={[styles.center, { paddingBottom: insets.bottom + 24 }]}>
            <Text style={styles.heroIcon}>{config.icon}</Text><Text style={styles.heroTitle}>{config.title}</Text>
            <Text style={styles.heroBody}>{config.subtitle}</Text>
            <Text style={styles.instructions}>{INSTRUCTIONS[game]}</Text>
            <Text style={styles.instructions}>{config.seconds} שניות. במעבר לרקע האימון מושהה; בחזרה אפשר להמשיך מאותה נקודה. הדיוק חשוב לא פחות מהמהירות.</Text>
            <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="lab-intro" />
            <Pressable onPress={start} style={styles.primaryButton}><Text style={styles.primaryButtonText}>התחל אימון</Text></Pressable>
          </ScrollView>
        ) : phase === 'result' ? (
          <ScrollView contentContainerStyle={[styles.center, { paddingBottom: insets.bottom + 32 }]}>
            <Text style={styles.heroIcon}>🏁</Text><Text style={styles.heroTitle}>האימון הושלם</Text>
            <View style={styles.resultRow}><Result value={String(score)} label="נכונות" /><Result value={attempts ? `${accuracy}%` : '—'} label="דיוק" /><Result value={String(attempts)} label="ניסיונות" /></View>
            {game === 'reaction' && responseTimes.current.length > 0 && <Text style={styles.instructions}>זמן תגובה ממוצע: {Math.round(responseTimes.current.reduce((a,b)=>a+b,0)/responseTimes.current.length)} מילישניות · מדד אימון תלוי מכשיר</Text>}
            <Text style={styles.instructions}>{recommendation}</Text>
            <Text style={styles.instructions}>זהו מדד לתרגול אישי, ולא ציון במבחן רשמי.</Text>
            {specialReport.status === 'saving' && <Text style={styles.instructions}>שומר את התוצאה במכשיר…</Text>}
            {specialReport.status === 'saved' && <Text style={styles.instructions}>התוצאה נשמרה בהיסטוריית האימונים.</Text>}
            {specialReport.status === 'error' && <View style={styles.reportStatus}><Text style={styles.instructions}>התוצאה עדיין לא נשמרה. אפשר לנסות לשמור שוב לפני שממשיכים.</Text><Pressable onPress={() => void specialReport.retry()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>נסה לשמור שוב</Text></Pressable></View>}
            <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="lab-result" />
            <Pressable onPress={start} style={styles.primaryButton}><Text style={styles.primaryButtonText}>נסה שוב</Text></Pressable>
            <Pressable onPress={showMenu} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>חזרה לכל האימונים</Text></Pressable>
            {!isPremium && !isAdmin && <PerformanceAccessCard area="lab" compact />}
          </ScrollView>
        ) : paused ? (
          <View style={styles.center}><Text style={styles.heroTitle}>האימון מושהה</Text><Text style={styles.instructions}>הזמן נעצר כשהאפליקציה עברה לרקע. המשך כשתהיה מוכן.</Text><Pressable onPress={resume} style={styles.primaryButton}><Text style={styles.primaryButtonText}>המשך אימון</Text></Pressable></View>
        ) : (
          <ScrollView contentContainerStyle={[styles.playArea, compact && styles.compactPlayArea, { paddingBottom: insets.bottom + (compact ? 8 : 28) }]} showsVerticalScrollIndicator={false}>
            <View style={styles.timerRow}><Text style={styles.timer}>{remaining}</Text><Text style={styles.liveScore}>נכון {score} מתוך {attempts}{['memory','spatial','pressure','switching','coding','scanning'].includes(game)?` · רמה ${domainLevel}/4`:''}</Text></View>
            {phase === 'memorize' && game === 'memory' ? <><Text style={styles.prompt}>זכור את הרצף משמאל לימין</Text><View style={styles.sequence}>{memorySequence.map((symbol, index) => <View key={`${symbol}-${index}`} style={styles.symbolCard}><Text style={styles.symbol}>{symbol}</Text></View>)}</View></>
              : phase === 'memorize' && game === 'spatial' ? <><Text style={styles.prompt}>זכור את מיקום המשבצות</Text><SpatialGrid highlighted={spatialSequence} onPress={() => undefined} disabled /></>
              : game === 'memory' ? <><Text style={styles.prompt}>בנה את הרצף משמאל לימין</Text><View style={styles.sequence}>{memoryInput.map((symbol, index) => <View key={`${symbol}-${index}`} style={styles.inputChip}><Text style={styles.symbolSmall}>{symbol}</Text></View>)}</View><View style={styles.symbolGrid}>{SYMBOLS.map(symbol => <Pressable key={symbol} onPress={() => chooseMemory(symbol)} style={styles.symbolButton}><Text style={styles.symbol}>{symbol}</Text></Pressable>)}</View></>
              : game === 'reaction' ? <><Text style={styles.prompt}>לחץ על הסמל החריג</Text><View style={styles.reactionGrid}>{reactionRound.cells.map((symbol, index) => <Pressable key={index} onPress={() => chooseReaction(index)} style={styles.reactionCell}><Text style={styles.symbol}>{symbol}</Text></Pressable>)}</View></>
              : game === 'pressure' ? <><Text style={styles.prompt}>האם השוויון נכון?</Text><View style={styles.equationCard}><Text style={styles.equation}>{pressureRound.label}</Text></View><BinaryAnswers onAnswer={choosePressure} /></>
              : game === 'switching' ? <><Text style={styles.prompt}>{switchRound.prompt}</Text><View style={styles.equationCard}><Text style={styles.equation}>{switchRound.number}</Text></View><BinaryAnswers onAnswer={chooseSwitch} /></>
              : game === 'coding' ? <><Text style={styles.prompt}>איזה מספר מייצג את הסמל?</Text><View style={styles.codeLegend}>{codingRound.symbols.map((symbol, index) => <View key={symbol} style={styles.codeKey}><Text style={styles.symbolSmall}>{symbol}</Text><Text style={styles.codeNumber}>{index + 1}</Text></View>)}</View><View style={styles.equationCard}><Text style={styles.codingTarget}>{codingRound.target}</Text></View><NumberAnswers values={codingRound.options} onAnswer={chooseCoding} /></>
              : game === 'sequence' ? <><Text style={[styles.prompt, compact&&styles.compactPrompt]}>מה המספר הבא ברצף? · רמה {sequenceRound.level}/4</Text><Text style={styles.sequenceRule}>{sequenceRound.rule}</Text><View style={styles.sequenceQuestion}>{sequenceRound.values.map((value, index) => <Text key={`${value}-${index}`} style={styles.sequenceNumber}>{value}</Text>)}</View><NumberAnswers values={sequenceRound.options} onAnswer={chooseSequence} /></>
              : game === 'scanning' ? <><Text style={styles.prompt}>כמה פעמים מופיע הסמל <Text style={styles.inlineTarget}>{scanningRound.target}</Text>?</Text><View style={styles.scanGrid}>{scanningRound.cells.map((symbol, index) => <View key={index} style={styles.scanCell}><Text style={styles.symbolSmall}>{symbol}</Text></View>)}</View><NumberAnswers values={scanningRound.options} onAnswer={chooseScanning} /></>
              : game === 'spatial' ? <><Text style={styles.prompt}>סמן את המשבצות שהוארו</Text><SpatialGrid highlighted={spatialInput} onPress={chooseSpatial} /></>
              : game === 'inhibition' ? <><Text style={styles.prompt}>בחר את משמעות המילה, לא את צבע הדיו</Text><View style={styles.equationCard}><Text style={[styles.colorWord, { color: inhibitionRound.ink.value }]}>{inhibitionRound.word.name}</Text></View><View style={styles.colorAnswers}>{COLORS.map(color => <Pressable key={color.name} onPress={() => chooseInhibition(color.name)} style={[styles.colorButton, { borderColor: color.value }]}><Text style={styles.colorButtonText}>{color.name}</Text></Pressable>)}</View></>
              : <><Text style={styles.prompt}>האם המספר 5 ומעלה וגם הסמל מלא?</Text><View style={styles.dualCard}><Text style={styles.equation}>{dualRound.number}</Text><Text style={styles.dualSymbol}>{dualRound.symbol}</Text></View><BinaryAnswers onAnswer={chooseDual} /></>}
          </ScrollView>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

function Result({ value, label }: { value: string; label: string }) { return <View style={styles.result}><Text style={styles.resultValue}>{value}</Text><Text style={styles.resultLabel}>{label}</Text></View>; }
function BinaryAnswers({ onAnswer }: { onAnswer: (answer: boolean) => void }) { return <View style={styles.answerRow}><Pressable onPress={() => onAnswer(true)} style={[styles.answerButton, styles.trueButton]}><Text style={styles.answerText}>כן</Text></Pressable><Pressable onPress={() => onAnswer(false)} style={[styles.answerButton, styles.falseButton]}><Text style={styles.answerText}>לא</Text></Pressable></View>; }
function NumberAnswers({ values, onAnswer }: { values: number[]; onAnswer: (answer: number) => void }) { return <View style={styles.numberAnswers}>{values.map(value => <Pressable key={value} onPress={() => onAnswer(value)} style={styles.numberButton}><Text style={styles.numberButtonText}>{value}</Text></Pressable>)}</View>; }
function SpatialGrid({ highlighted, onPress, disabled = false }: { highlighted: number[]; onPress: (index: number) => void; disabled?: boolean }) { return <View style={styles.spatialGrid}>{Array.from({ length: 16 }, (_, index) => <Pressable key={index} disabled={disabled} onPress={() => onPress(index)} style={[styles.spatialCell, highlighted.includes(index) && styles.spatialCellActive]} accessibilityRole="button" accessibilityLabel={`משבצת ${index + 1}`} />)}</View>; }

const styles = StyleSheet.create({
  reportStatus: { width: '100%', maxWidth: 520 },
  root: { flex: 1 }, safe: { flex: 1 }, content: { padding: 18, gap: 14 }, header: { direction: 'ltr', minHeight: 72, paddingHorizontal: 16, flexDirection: 'row-reverse', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: Colors.border }, headerCopy: { direction: 'ltr', flex: 1, alignItems: 'center' }, headerSpacer: { width: 44 }, iconButton: { direction: 'ltr', width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' }, iconButtonText: { color: Colors.text, fontSize: 28 }, eyebrow: { alignSelf: 'stretch',  textAlign: 'right', writingDirection: 'rtl', color: Colors.primaryLight, fontFamily: FontFamily.medium, fontSize: FontSize.xs }, headerTitle: { alignSelf: 'stretch',  textAlign: 'right', writingDirection: 'rtl', color: Colors.text, fontFamily: FontFamily.bold, fontSize: FontSize.lg,  }, lead: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: FontSize.base, textAlign: 'right', writingDirection: 'rtl', lineHeight: 24 }, gameCard: { direction: 'ltr', minHeight: 116, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, padding: 16, flexDirection: 'row-reverse', alignItems: 'center', gap: 14, ...Shadow.sm }, pressed: { opacity: 0.78 }, gameIcon: { direction: 'ltr', width: 66, height: 66, borderRadius: Radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, gameIconText: { fontSize: 30 }, gameCopy: { direction: 'ltr', flex: 1, alignItems: 'flex-end' }, gameTitle: { textAlign: 'right', writingDirection: 'rtl', color: Colors.text, fontFamily: FontFamily.bold, fontSize: FontSize.lg,  }, gameSubtitle: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: FontSize.sm, textAlign: 'right', writingDirection: 'rtl', marginTop: 4 }, gameMeta: { textAlign: 'right', writingDirection: 'rtl', fontFamily: FontFamily.bold, fontSize: FontSize.xs, marginTop: 8 }, lockBadge: { borderRadius: 12, backgroundColor: Colors.primaryLighter, paddingHorizontal: 9, paddingVertical: 5 }, lockText: { color: Colors.primaryLight, fontFamily: FontFamily.bold, fontSize: FontSize.xs }, chevron: { color: Colors.textSecondary, fontSize: 28 }, center: { direction: 'ltr', flexGrow: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 16 }, heroIcon: { fontSize: 58 }, heroTitle: { alignSelf: 'stretch',  width: '100%', textAlign: 'right', writingDirection: 'rtl', color: Colors.text, fontFamily: FontFamily.heading, fontSize: FontSize['3xl'],  }, heroBody: { alignSelf: 'stretch',  width: '100%', textAlign: 'right', writingDirection: 'rtl', color: Colors.primaryLight, fontFamily: FontFamily.bold, fontSize: FontSize.lg,   }, instructions: { alignSelf: 'stretch',  width: '100%', textAlign: 'right', writingDirection: 'rtl', maxWidth: 520, color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: FontSize.base, lineHeight: 25,   }, primaryButton: { direction: 'ltr', width: '100%', maxWidth: 440, minHeight: 56, borderRadius: Radius.md, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 12 }, primaryButtonText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.lg }, secondaryButton: { minHeight: 48, paddingHorizontal: 22, justifyContent: 'center' }, secondaryButtonText: { color: Colors.primaryLight, fontFamily: FontFamily.bold, fontSize: FontSize.base }, playArea: { direction: 'ltr', flexGrow: 1, minWidth: 0, padding: 20, alignItems: 'center', justifyContent: 'center' }, compactPlayArea: { paddingHorizontal: 12, paddingTop: 8, justifyContent: 'flex-start' }, compactPrompt: { marginBottom: 10, fontSize: 17 }, sequenceRule:{ alignSelf: 'stretch',  width: '100%', textAlign: 'right', writingDirection: 'rtl',color:Colors.textSecondary,fontFamily:FontFamily.medium,fontSize:13,marginBottom:10,maxWidth:440}, timerRow: { direction: 'ltr', width: '100%', maxWidth: 440, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 26 }, timer: { writingDirection: 'ltr', color: Colors.warning, fontFamily: FontFamily.bold, fontSize: FontSize['2xl'] }, liveScore: { textAlign: 'right', writingDirection: 'rtl', color: Colors.textSecondary, fontFamily: FontFamily.medium, fontSize: FontSize.sm,  }, prompt: { alignSelf: 'stretch',  width: '100%', textAlign: 'right', writingDirection: 'rtl', color: Colors.text, fontFamily: FontFamily.bold, fontSize: FontSize.xl,   marginBottom: 22 }, sequence: { direction: 'ltr', width: '100%', maxWidth: 440, minHeight: 72, flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 22 }, symbolCard: { direction: 'ltr', flex: 1, minWidth: 0, maxWidth: 58, height: 66, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.primaryLight, backgroundColor: Colors.primaryLighter, alignItems: 'center', justifyContent: 'center' }, inputChip: { direction: 'ltr', width: 42, height: 48, borderRadius: Radius.sm, backgroundColor: Colors.surfaceStrong, alignItems: 'center', justifyContent: 'center' }, symbol: { color: Colors.text, fontSize: 29 }, symbolSmall: { color: Colors.text, fontSize: 21 }, symbolGrid: { direction: 'ltr', width: '100%', maxWidth: 360, flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }, symbolButton: { direction: 'ltr', width: '29%', aspectRatio: 1, maxWidth: 96, borderRadius: Radius.md, backgroundColor: Colors.surfaceStrong, borderWidth: 1, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center' }, reactionGrid: { direction: 'ltr', width: '100%', maxWidth: 360, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, reactionCell: { direction: 'ltr', width: '30%', aspectRatio: 1, borderRadius: Radius.md, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }, equationCard: { direction: 'ltr', width: '100%', maxWidth: 440, minHeight: 150, borderRadius: Radius.lg, backgroundColor: Colors.surfaceStrong, borderWidth: 1, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center' }, equation: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: FontSize['2xl'], textAlign:'center', writingDirection:'ltr', flexShrink:1 }, answerRow: { direction: 'ltr', width: '100%', maxWidth: 440, flexDirection: 'row-reverse', gap: 12, marginTop: 20 }, answerButton: { direction: 'ltr', flex: 1, minHeight: 62, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' }, trueButton: { backgroundColor: Colors.success }, falseButton: { backgroundColor: Colors.danger }, answerText: { color: '#081018', fontFamily: FontFamily.bold, fontSize: FontSize.lg }, spatialGrid: { direction: 'ltr', width: '100%', maxWidth: 340, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }, spatialCell: { width: '23%', aspectRatio: 1, borderRadius: Radius.sm, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.borderStrong }, spatialCellActive: { backgroundColor: Colors.success, borderColor: '#9FFFD8' }, colorWord: { fontFamily: FontFamily.bold, fontSize: 48 }, colorAnswers: { direction: 'ltr', width: '100%', maxWidth: 440, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10, marginTop: 18 }, colorButton: { direction: 'ltr', width: '48%', minHeight: 58, borderRadius: Radius.md, borderWidth: 2, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' }, colorButtonText: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: FontSize.base }, dualCard: { direction: 'ltr', width: '100%', maxWidth: 440, minHeight: 150, borderRadius: Radius.lg, backgroundColor: Colors.surfaceStrong, borderWidth: 1, borderColor: Colors.borderStrong, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 36 }, dualSymbol: { color: Colors.primaryLight, fontSize: 48 }, resultRow: { direction: 'ltr', width: '100%', maxWidth: 480, flexDirection: 'row-reverse', gap: 10 }, result: { direction: 'ltr', flex: 1, minHeight: 92, borderRadius: Radius.md, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }, resultValue: { writingDirection: 'ltr', color: Colors.text, fontFamily: FontFamily.bold, fontSize: FontSize['2xl'] }, resultLabel: { textAlign: 'right',  alignSelf: 'stretch',  color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: FontSize.sm },
  codeLegend: { direction: 'ltr', width: '100%', maxWidth: 440, flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }, codeKey: { direction: 'ltr', flex: 1, minWidth: 42, minHeight: 52, borderRadius: Radius.sm, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', gap: 4 }, codeNumber: { writingDirection: 'ltr', color: Colors.textSecondary, fontFamily: FontFamily.bold, fontSize: FontSize.sm }, codingTarget: { color: Colors.primaryLight, fontSize: 58 }, numberAnswers: { direction: 'ltr', width: '100%', maxWidth: 440, flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 }, numberButton: { direction: 'ltr', flex: 1, minWidth: 52, minHeight: 48, borderRadius: Radius.md, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' }, numberButtonText: { writingDirection: 'ltr', color: Colors.text, fontFamily: FontFamily.bold, fontSize: FontSize.lg, textAlign:'center' }, sequenceQuestion: { direction: 'ltr', width: '100%', maxWidth: 440, minHeight: 82, padding: 8, gap: 8, flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', borderRadius: Radius.lg, backgroundColor: Colors.surfaceStrong, borderWidth: 1, borderColor: Colors.borderStrong }, sequenceNumber: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: FontSize.lg, writingDirection:'ltr' }, scanGrid: { direction: 'ltr', width: '100%', maxWidth: 360, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }, scanCell: { direction: 'ltr', width: '21%', aspectRatio: 1, borderRadius: Radius.sm, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }, inlineTarget: { color: Colors.success, fontSize: FontSize['2xl'] },
});
