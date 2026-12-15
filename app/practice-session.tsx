import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Animated, Alert, Modal, KeyboardAvoidingView, Platform, AppState, Image } from 'react-native';
import { Text, TextInput } from "../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useRootNavigationState } from 'expo-router';
import * as Haptics from '../utils/haptics';
import { usePracticeStore, persistCurrentPracticeSession, persistCompletedPracticeSession, readCompletedPracticeSession } from '../store/practiceStore';
import { useUserStore } from '../store/userStore';
import { useAdminStore } from '../store/adminStore';
import { useSettingsStore } from '../store/settingsStore';
import { fetchQuestionById, fetchQuestions, loadUserSessionHistory } from '../lib/db';
import { starterQuestions } from '../utils/guidedPractice';
import { trackGrowth } from '../lib/growth';
import { buildTrainingPlan, difficultyPool, estimateAbility, prioritizeQuestions, summarizeBehavior, secondsLeft, elapsedMs } from '../utils/trainingEngine';
import type { HistoryEntry } from '../utils/trainingEngine';
import { routeParam, ownerOfSource, trainingLimit, advanceExamClock, endExamBreak, examExpired, validExamClock } from '../utils/trainingSafety';
import { saveTrainingReport, loadLocalTrainingReports } from '../lib/trainingReports';
import { shuffleOptionsSafely } from '../utils/optionOrder';
import { shuffleArray } from '../utils/shuffle';
import { dedupePracticeQuestions } from '../utils/questionSelection';
import { useNotesStore } from '../store/notesStore';
import { AdBanner } from '../components/AdBanner';
import { QuestionCard } from '../components/QuestionCard';
import { VisualImage } from '../components/VisualImage';
import { ProgressBar } from '../components/ProgressBar';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../constants/theme';
import { calcAllScores } from '../utils/scoring';
import { calcSmartExamScore } from '../utils/smartExam';
import { Question, SessionMode } from '../data/types';
import { generateSmartExamQuestions, GeneratedExamSection } from '../utils/smartExam';
import { logger } from '../utils/logger';
import { canAccessMode, canAccessQuestion, canAccessTopic, getSessionQuestionLimit } from '../lib/accessControl';
import { isEnglishPracticeTopic } from '../utils/topicVisibility';
import { claimFreePracticeSession } from '../lib/freePracticeUsage';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { questionTextStyle, formatQuestionText } from '../utils/textDirection';

const SPEED_LIMIT = 60; // seconds per question in speed mode
const KNOWN_SESSION_MODES: readonly SessionMode[] = ['practice', 'speed', 'simulation', 'review', 'adaptive'];

export default function PracticeSession() {
  const reducedMotion = useReducedMotion();
  const rawParams = useLocalSearchParams<{
    topicId: string;
    targetId: string;
    mode?: SessionMode;
    templateId?: string;
    questionLimit?: string;
    difficulty?: string; // 'easy' | 'medium' | 'hard' | 'all'
    questionId?: string;
    challengeQuestionId?: string;
    challengeId?: string;
    adminPreview?: string;
    resumeSessionId?: string;
    starter?: string;
  }>();
  const topicId=routeParam(rawParams.topicId),targetId=routeParam(rawParams.targetId),mode=routeParam(rawParams.mode) as SessionMode|undefined;
  const templateId=routeParam(rawParams.templateId),questionLimit=routeParam(rawParams.questionLimit),difficulty=routeParam(rawParams.difficulty);
  const questionId=routeParam(rawParams.questionId),challengeQuestionId=routeParam(rawParams.challengeQuestionId),challengeId=routeParam(rawParams.challengeId),adminPreview=routeParam(rawParams.adminPreview);

  const resumeSessionId=routeParam(rawParams.resumeSessionId);
  const rootNavigationState = useRootNavigationState();
  const rootNavigationReady = !!rootNavigationState?.key;
  const insets = useSafeAreaInsets();

  const {
    session, startSession, submitAnswer, skipQuestion,
    completeUnansweredAsSkipped, nextQuestion, endSession, discardSession, getCurrentQuestion, getAdaptiveNext,
    hasHydratedSession, hydratedOwner, hydrationFailed, hydrateSession, recordSelection, updateSimulation,
  } = usePracticeStore();

  const {
    recordAnswer, recordSession, getTopicLevel, topicPerformance, userId, name: userName,
    isPremium, isGuest, isLoaded, earnBadge, claimDailyChallengeBonus,
  } = useUserStore();
  const {
    templates, questions: adminQuestions, topics, targets, practiceSettings, examSettings,
    freePracticeLimit, premiumConfig, appConfig, dailyChallenges, addSessionRecord, isAdmin,
    loadAdminData, loadPublicData,
  } = useAdminStore();

  const {
    showTimerInPractice,
    shuffleOptions: userShuffleOptions,
    autoAdvanceDelay: userAutoAdvanceDelay,
    showExplanationAuto: userShowExplanationAuto,
  } = useSettingsStore();

  // User settings always carry a value (store defaults), so a user value at its "off" default
  // (0 seconds) falls back to the admin default; any explicit user choice wins.
  const autoAdvanceDelay = userAutoAdvanceDelay > 0
    ? userAutoAdvanceDelay
    : Math.max(0, Math.round(Number(practiceSettings.autoAdvanceDelaySeconds) || 0));
  // Explanations: the user store defaults to "on" and cannot tell a default from an explicit
  // choice, so the user value (on by default, off only when the user turned it off) always wins;
  // admin showExplanationsAuto=true is therefore already honoured unless the user opted out.
  const showExplanationAuto = userShowExplanationAuto;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);
  const [timer, setTimer] = useState(practiceSettings.speedModeSecondsPerQuestion);
  const [simulationRemaining, setSimulationRemaining] = useState(0);
  const [autoAdvanceCountdown, setAutoAdvanceCountdown] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [showLive, setShowLive] = useState(true);
  const [isFinishing, setIsFinishing] = useState(false);
  const [finishSaveFailed,setFinishSaveFailed]=useState(false);
  const [resumeBlocked,setResumeBlocked]=useState(false);
  const [resumeMissing,setResumeMissing]=useState(false);
  const mountedRef=useRef(true);
  useEffect(()=>{mountedRef.current=true;return()=>{mountedRef.current=false;};},[]);

  // Flush the owner-bound snapshot before iOS suspends the JS runtime.
  // Existing wall-clock deadlines remain authoritative; no timer is paused here.
  useEffect(() => {
    const checkpoint = () => {
      const state = usePracticeStore.getState();
      const owner = useUserStore.getState().userId;
      if (owner && state.session && state.hydratedOwner === owner &&
          ownerOfSource(state.session.sourceKey) === owner) {
        void persistCurrentPracticeSession().catch(() => false);
      }
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'inactive' || state === 'background') checkpoint();
    });
    const visibilityChanged = () => {
      if (document.visibilityState === 'hidden') checkpoint();
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', visibilityChanged);
    }
    return () => {
      subscription.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', visibilityChanged);
      }
    };
  }, []);

  // Favorite & note features — persisted per question id on the device
  const notes = useNotesStore(s => s.notes);
  const favorites = useNotesStore(s => s.favorites);
  const loadNotes = useNotesStore(s => s.load);
  const setNote = useNotesStore(s => s.setNote);
  const toggleFavorite = useNotesStore(s => s.toggleFavorite);
  useEffect(() => {
    loadNotes().catch(() => null);
  }, [loadNotes]);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteTargetId, setNoteTargetId] = useState<string | null>(null);

  // Simulation state
  const [examSections, setExamSections] = useState<GeneratedExamSection[]>([]);
  const [currentSectionIdx, setCurrentSectionIdx] = useState(0);
  const [showRestScreen, setShowRestScreen] = useState(false);
  const [restCountdown, setRestCountdown] = useState(0);
  const restTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simulationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Wall-clock deadline of the simulation; null while paused (rest screen) or not running.
  const simulationDeadlineRef = useRef<number | null>(null);
  const simulationRemainingRef = useRef(0);
  const ownSessionIdRef = useRef<string | null>(null);
  // State mirror of ownSessionIdRef: guarantees a re-render once the id is known. On the legacy
  // (non-concurrent) native renderer the store update inside startSession renders synchronously,
  // before the ref is assigned, which would otherwise leave the screen on "loading".
  const [ownSessionId, setOwnSessionId] = useState<string | null>(null);
  const isSingleQuestionSession = !!(challengeQuestionId ?? questionId);
  const requestedMode = mode && KNOWN_SESSION_MODES.includes(mode) ? mode : undefined;
  const effectiveMode: SessionMode =
    requestedMode && !(requestedMode === 'simulation' && (!templateId || isSingleQuestionSession))
      ? requestedMode
      : (challengeQuestionId ? 'speed' : 'practice');
  const isSimulation = effectiveMode === 'simulation';
  const starterRequested=rawParams.starter==='1'&&effectiveMode==='practice'&&questionLimit==='5'&&!templateId&&!questionId&&!challengeQuestionId;
  const starterErrorAttempt=useRef(-1);
  useEffect(()=>{
    if(starterRequested&&loadError&&starterErrorAttempt.current!==loadAttempt){starterErrorAttempt.current=loadAttempt;trackGrowth('starter_error');}
  },[starterRequested,loadError,loadAttempt]);
  const isAdminPreview = adminPreview === '1' && isAdmin;
  const hasPremiumAccess = isPremium || isAdminPreview;
  const sessionSourceKey = [
    targetId ?? '', topicId ?? '', effectiveMode, templateId ?? '', questionId ?? '',
    challengeQuestionId ?? '', challengeId ?? '', difficulty ?? '', questionLimit ?? '',
    isAdminPreview ? 'admin' : 'user', userId,
  ].join('|');

  const explanationAnim = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoAdvanceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishingRef = useRef(false);
  const questionActionRef = useRef<string | null>(null);

  const topic = topics.find(t => t.id === (topicId ?? ''));
  const target = targets.find(t => t.id === (targetId ?? ''));
  const isSpeedMode = effectiveMode === 'speed';
  const currentQuestionId = session?.questions[session.currentIndex]?.id ?? '';

  // Preload only the next authorized questions already present in the session.
  // Inline SVGs do not require network fetches; never load explanations early.
  const prefetchedImages=useRef<{sessionId:string;urls:Set<string>}>({sessionId:'',urls:new Set()});
  useEffect(()=>{
    if(!session||session.finalizedAt||ownerOfSource(session.sourceKey)!==userId||typeof Image.prefetch!=='function')return;
    if(prefetchedImages.current.sessionId!==session.id)prefetchedImages.current={sessionId:session.id,urls:new Set()};
    const cache=prefetchedImages.current.urls;
    const next=session.questions.slice(session.currentIndex+1,session.currentIndex+3)
      .filter(q=>canAccessQuestion(q,hasPremiumAccess));
    const urls=next.flatMap(q=>[q.mediaType==='image'?q.mediaUrl:undefined,...q.options.map(o=>o.imageUrl)])
      .filter((uri):uri is string=>typeof uri==='string'&&/^https:\/\//i.test(uri)&&!cache.has(uri));
    for(const uri of [...new Set(urls)].slice(0,4)){
      if(cache.size>=64)cache.clear();
      cache.add(uri);
      void Promise.resolve().then(()=>Image.prefetch(uri)).catch(()=>undefined);
    }
  },[session?.id,currentQuestionId,session?.questions,session?.finalizedAt,userId,hasPremiumAccess]);


  useEffect(() => {
    questionActionRef.current = null;
  }, [session?.id,currentQuestionId]);

  const claimQuestionAction = useCallback((): Question | null => {
    const current = getCurrentQuestion();
    const active=usePracticeStore.getState().session;
    if(!current||!active||active.finalizedAt||!ownSessionIdRef.current||active.id!==ownSessionIdRef.current||ownerOfSource(active.sourceKey)!==useUserStore.getState().userId||active.answers.some(a=>a.questionId===current.id)||questionActionRef.current===current.id)return null;
    questionActionRef.current = current.id;
    return current;
  }, [getCurrentQuestion]);

  // Starts a session and remembers its id, so a stale session left in the store
  // (previous visit, another screen) is never rendered or finished by this screen.
  const beginSession = useCallback((config: Parameters<typeof startSession>[0]) => {
    if(!mountedRef.current||useUserStore.getState().userId!==userId||usePracticeStore.getState().hydratedOwner!==userId)return;
    const existing=usePracticeStore.getState().session;
    if(existing){if(existing.sourceKey===sessionSourceKey){ownSessionIdRef.current=existing.id;setOwnSessionId(existing.id);setLoadError(false);}else setResumeBlocked(true);return;}
    const orderById=new Map<string,Question>();
    const stabilize=(q:Question)=>{
      const old=orderById.get(q.id);if(old)return old;
      const prepared=(practiceSettings.shuffleAnswerOptions||userShuffleOptions)?{...q,options:shuffleOptionsSafely(q.options,shuffleArray,q.explanation)}:q;
      orderById.set(q.id,prepared);return prepared;
    };
    startSession({ ...config, guidedStarter:starterRequested, questions:config.questions.map(stabilize),adaptiveCandidates:config.adaptiveCandidates?.map(stabilize),sourceKey: sessionSourceKey, speedSecondsPerQuestion: effectiveMode==='speed'?Math.max(1, Number(practiceSettings.speedModeSecondsPerQuestion)||60):undefined });
    const current=usePracticeStore.getState().session;
    const id=current?.sourceKey===sessionSourceKey?current.id:null;
    if(!id){setLoadError(true);return;}
    ownSessionIdRef.current = id;
    setOwnSessionId(id);
    if(starterRequested)trackGrowth('starter_start');
    setLoadError(false);
  }, [sessionSourceKey, startSession, effectiveMode, practiceSettings.speedModeSecondsPerQuestion,practiceSettings.shuffleAnswerOptions,userShuffleOptions,userId,starterRequested]);

  // Fresh selection/reveal state for every new session.
  useEffect(() => {
    const active = usePracticeStore.getState().session;
    const current = active?.questions[active.currentIndex];
    const answer = active?.answers.find(a => a.questionId === current?.id);
    const selection = active?.selection?.questionId === current?.id ? active?.selection : undefined;
    const restoreReveal = !!answer && !isSimulation && !answer.isSkipped;
    setSelectedId(answer?.selectedAnswerId || selection?.optionId || null);
    setRevealed(restoreReveal);
    setLastAnswerCorrect(restoreReveal && !!answer?.isCorrect);
    setShowExplanation(restoreReveal && showExplanationAuto);
    explanationAnim.setValue(restoreReveal && showExplanationAuto ? 1 : 0);
  }, [session?.id, currentQuestionId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Whether to show the timer (speed mode OR user enabled showTimerInPractice OR admin forced showTimerAlways)
  const showTimer = isSimulation || isSpeedMode || showTimerInPractice || practiceSettings.showTimerAlways;

  const exitToPractice = useCallback(() => {
    router.replace('/(tabs)/practice');
  }, []);

  const claimQuotaIfNeeded = useCallback(async (): Promise<boolean> => {
    const needsQuota =
      !hasPremiumAccess &&
      !isSimulation &&
      !isAdminPreview &&
      !questionId &&
      !challengeQuestionId; // the daily challenge must not consume a free practice session

    if (!needsQuota) return true;

    try {
      const claim = await claimFreePracticeSession({
        userId: userId ?? '',
        attemptKey:sessionSourceKey,
        isGuest,
        dailyLimit: Math.max(1, premiumConfig.freeUserSessionLimit),
        cooldownMinutes: Math.max(0, appConfig.sessionCooldownMinutes),
      });

      if(!mountedRef.current||useUserStore.getState().userId!==userId)return false;
      if (claim.allowed) return true;

      Alert.alert(
        'מגבלת תרגול חינמי',
        claim.reason ?? 'לא ניתן להתחיל סשן חינמי כרגע.',
        [
          { text: 'שדרג', onPress: () => router.replace('/paywall') },
          { text: 'חזרה', onPress: exitToPractice },
        ],
      );
      return false;
    } catch (error: any) {
      const rawMessage = String(error?.message ?? '');
      logger.error('practiceSession:quota', 'בדיקת מכסת התרגול נכשלה', rawMessage);
      const authorizationProblem = /401|unauthori[sz]ed|jwt|auth/i.test(rawMessage);
      Alert.alert(
        'לא ניתן להתחיל כרגע',
        authorizationProblem
          ? 'לא הצלחנו לאמת את סשן המשתמש מול השרת. חזור למסך התרגול ונסה להתחיל מחדש.'
          : 'לא הצלחנו לבדוק את מכסת התרגול מול השרת. נסה שוב בעוד רגע.',
        [{ text: 'חזרה לתרגול', onPress: exitToPractice }],
      );
      return false;
    }
  }, [
    hasPremiumAccess,
    isSimulation,
    isAdminPreview,
    questionId,
    challengeQuestionId,
    userId,
    sessionSourceKey,
    isGuest,
    premiumConfig.freeUserSessionLimit,
    appConfig.sessionCooldownMinutes,
    exitToPractice,
  ]);

  const formatClock = (seconds: number) => {
    const safe = Math.max(0, seconds);
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const startSimulationPreview = useCallback((availableTemplates = templates, availableQuestions: Question[] = adminQuestions) => {
    if (!templateId) return false;
    const template = availableTemplates.find(t => t.id === templateId);
    if (!template) {
      Alert.alert('שגיאה', 'תבנית המבחן לא נמצאה');
      exitToPractice();
      return false;
    }

    const adaptiveElos = Object.fromEntries(
      Object.entries(topicPerformance).map(([id, performance]) => [
        id,
        performance.currentLevel === 'advanced'
          ? 1600
          : performance.currentLevel === 'intermediate'
            ? 1300
            : 1000,
      ])
    );

    const generated = generateSmartExamQuestions(
      template,
      availableQuestions.filter(q =>
        q.validationStatus === 'validated' &&
        canAccessQuestion(q, hasPremiumAccess)
      ),
      adaptiveElos
    );

    const expectedQuestionCount = (template.smartRules?.length ? template.smartRules : template.rules)
      .reduce((sum, rule) => sum + Math.max(0, Math.floor(Number(rule.count) || 0)), 0);

    if (generated.allQuestions.length === 0 || generated.allQuestions.length < expectedQuestionCount) {
      Alert.alert(
        'המבחן אינו זמין כרגע',
        `לא ניתן לבנות מבחן מלא: נמצאו ${generated.allQuestions.length} מתוך ${expectedQuestionCount} שאלות נדרשות. לא נתחיל מבחן חלקי.`
      );
      exitToPractice();
      return false;
    }

    setExamSections(generated.sections);
    const configuredMinutes = Number(template.timeLimitMinutes);
    const totalSimulationSeconds = Number.isFinite(configuredMinutes) && configuredMinutes > 0
      ? Math.round(configuredMinutes * 60)
      : generated.sections.reduce((sum, section) => sum + section.timeLimitSeconds, 0)
        || Math.max(1, generated.estimatedMinutes) * 60;
    setSimulationRemaining(totalSimulationSeconds);
    simulationRemainingRef.current = totalSimulationSeconds;
    simulationDeadlineRef.current = null;
    const firstSection = generated.sections[0];
    beginSession({
      simulation: { deadlineMs: Date.now() + totalSimulationSeconds * 1000, sectionIndex: 0, restSeconds:Math.max(0,Math.min(3600,Number(template.restTimeBetweenRules??examSettings.defaultRestTimeBetweenRules)||0)), passingScore:Math.max(0,Math.min(100,Number(template.passingScore??examSettings.defaultPassingScore)||0)), sections: generated.sections.map(section => ({ ruleId: section.ruleId, ruleName: section.ruleName, topicId: section.topicId, count: section.questions.length, timeLimitSeconds: section.timeLimitSeconds, useAdaptive: section.useAdaptive })) },
      targetId: targetId ?? template.targetId ?? '',
      topicId: firstSection?.topicId ?? topicId ?? '',
      mode: 'simulation',
      questions: generated.allQuestions,
    });
    return true;
  }, [adminQuestions, beginSession, exitToPractice, hasPremiumAccess, targetId, templateId, templates, topicId, topicPerformance]);

  const handleTimeUp = useCallback((expectedId?:string) => {
    if (expectedId && getCurrentQuestion()?.id !== expectedId) return;
    if (timerRef.current) clearInterval(timerRef.current);
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    if (revealed) return;
    const timedOutQuestion = claimQuestionAction();
    if (!timedOutQuestion) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setSelectedId(null);
    setRevealed(false);
    setLastAnswerCorrect(false);
    setShowExplanation(false);
    explanationAnim.setValue(0);
    skipQuestion();
    const hasMore = nextQuestion();
    if (!hasMore) finishSessionRef.current();
  }, [revealed, claimQuestionAction, getCurrentQuestion]); // eslint-disable-line react-hooks/exhaustive-deps

  // Initialize session — simulation mode or free practice
  useEffect(() => {
    if (!rootNavigationReady || !isLoaded) return;
    if(!userId){router.replace('/auth');return;}
    if(hydrationFailed&&hydratedOwner===userId){setLoadError(true);return;}
    if (!hasHydratedSession || hydratedOwner!==userId) {
      hydrateSession(userId).catch(() => null);
      return;
    }
    let cancelled = false;
    let loadTimeout: ReturnType<typeof setTimeout> | null = null;
    let scheduledFinish:ReturnType<typeof setTimeout>|null=null;
    finishingRef.current = false;
    setIsFinishing(false);setFinishSaveFailed(false);setResumeBlocked(false);setResumeMissing(false);setShowRestScreen(false);setCurrentSectionIdx(0);setExamSections([]);

    const startLoadTimeout = () => {
      setLoadError(false);
      loadTimeout = setTimeout(() => {
        // Never flag a load error once our session has started.
        if (cancelled || ownSessionIdRef.current) return;
        setLoadError(true);
      }, 10000);
    };

    const cleanup = () => {
      cancelled = true;
      if (loadTimeout) clearTimeout(loadTimeout);
      if(scheduledFinish)clearTimeout(scheduledFinish);
      if (timerRef.current) clearInterval(timerRef.current);
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
      if (restTimerRef.current) clearInterval(restTimerRef.current);
      if (simulationTimerRef.current) clearInterval(simulationTimerRef.current);
    };

    const resumableSession = usePracticeStore.getState().session;
    // Explicit resume is tied to the exact saved attempt, not merely a
    // matching topic/route. A stale link must never consume a new quota.
    if(resumeSessionId&&resumableSession?.id!==resumeSessionId){
      void readCompletedPracticeSession(userId,resumeSessionId).then(saved=>{
        if(cancelled||!mountedRef.current||useUserStore.getState().userId!==userId)return;
        if(saved){router.replace({pathname:'/results',params:{sessionId:saved.id,topicId:saved.topicId,targetId:saved.targetId}});}
        else setResumeMissing(true);
      });
      return cleanup;
    }
    if (
      resumableSession?.sourceKey === sessionSourceKey
      && resumableSession.questions.length > 0
      && resumableSession.answers.length <= resumableSession.questions.length
      && resumableSession.questions.every(q => canAccessQuestion(q, hasPremiumAccess))
      && (resumableSession.adaptiveCandidates ?? []).every(q => canAccessQuestion(q, hasPremiumAccess))
      && (!topic || canAccessTopic(topic, hasPremiumAccess, premiumConfig))
      && canAccessMode(effectiveMode, hasPremiumAccess, premiumConfig, practiceSettings.premiumOnlyModes)
      && (hasPremiumAccess || (!isSimulation && [...resumableSession.questions,...(resumableSession.adaptiveCandidates??[])].every(q=>q.difficulty<=Math.min(premiumConfig.freeUserMaxDifficulty,practiceSettings.freeUserMaxDifficulty))))
      && (!isSimulation || (hasPremiumAccess&&validExamClock(resumableSession.simulation,resumableSession.questions.length)))
    ) {
      ownSessionIdRef.current = resumableSession.id;
      setOwnSessionId(resumableSession.id);
      const answeredCurrent=resumableSession.answers.find(a=>a.questionId===resumableSession.questions[resumableSession.currentIndex]?.id);
      if(resumableSession.finalizedAt||resumableSession.answers.length>=resumableSession.questions.length){
        scheduledFinish=setTimeout(()=>{if(!cancelled)finishSessionRef.current();},0);
      }else if(answeredCurrent&&(isSimulation||answeredCurrent.isSkipped)){
        if(effectiveMode==='adaptive'){
          if(!getAdaptiveNext())scheduledFinish=setTimeout(()=>{if(!cancelled)finishSessionRef.current();},0);
        }else{
          const previous=resumableSession.simulation;
          if(previous&&examExpired(previous,Date.now()))scheduledFinish=setTimeout(()=>{if(!cancelled)finishSessionRef.current();},0);
          else{
            const next=previous?advanceExamClock(previous,resumableSession.currentIndex+1,Date.now(),previous.restSeconds??0):undefined;
            if(!nextQuestion(next,next?.pausedUntilMs))scheduledFinish=setTimeout(()=>{if(!cancelled)finishSessionRef.current();},0);
          }
        }
      }
      if (isSimulation) {
        const restored=usePracticeStore.getState().session;
        const snapshot=restored?.simulation;
        if(restored&&snapshot){
          let offset=0;
          setExamSections(snapshot.sections.map(section=>{const questions=restored.questions.slice(offset,offset+section.count);offset+=section.count;return {...section,questions};}));
          setCurrentSectionIdx(snapshot.sectionIndex);
          setSimulationRemaining(secondsLeft(snapshot.deadlineMs,Date.now()));
          if(snapshot.pausedUntilMs!==undefined){
            if(snapshot.pausedUntilMs>Date.now()){
              setShowRestScreen(true);setRestCountdown(secondsLeft(snapshot.pausedUntilMs,Date.now()));
              setCurrentSectionIdx(Math.max(0,snapshot.sectionIndex-1));
            }else{
              const ended=endExamBreak(snapshot,Date.now());updateSimulation(ended.clock,ended.questionStartedAtMs);
            }
          }
        }
      }
      setLoadError(false);
      return cleanup;
    }

    if(resumableSession&&ownerOfSource(resumableSession.sourceKey)===userId){
      setResumeBlocked(true);return cleanup;
    }
    if(resumableSession)usePracticeStore.getState().discardSession();
    ownSessionIdRef.current = null;
    setOwnSessionId(null);

    if (topic && isEnglishPracticeTopic(topic)) {
      Alert.alert('תרגול לא זמין', 'תרגול אנגלית הוסר כרגע מהאפליקציה.');
      exitToPractice();
      return;
    }

    if (!isAdminPreview) {
      if (isSimulation && appConfig.featureFlags.simulations === false) {
        Alert.alert('לא זמין כרגע', 'הסימולציות הושבתו זמנית על ידי מנהל המערכת.');
        exitToPractice();
        return;
      }
      if (effectiveMode === 'speed' && appConfig.featureFlags.speedMode === false) {
        Alert.alert('לא זמין כרגע', 'מצב המהירות הושבת זמנית על ידי מנהל המערכת.');
        exitToPractice();
        return;
      }
      if (challengeQuestionId && appConfig.featureFlags.dailyChallenge === false) {
        Alert.alert('לא זמין כרגע', 'האתגר היומי הושבת זמנית על ידי מנהל המערכת.');
        exitToPractice();
        return;
      }
    }

    const singleQuestionId = challengeQuestionId ?? questionId;
    if (singleQuestionId) {
      startLoadTimeout();

      Promise.resolve(adminQuestions.find(q => q.id === singleQuestionId) ?? null)
        .then(localQuestion => localQuestion ?? fetchQuestionById(singleQuestionId))
        .then(async previewQuestion => {
          if (loadTimeout) clearTimeout(loadTimeout);
          if (cancelled) return;
          if (!previewQuestion) {
            Alert.alert('שגיאה', challengeQuestionId ? 'שאלת האתגר היומי לא נמצאה.' : 'השאלה לתצוגה מקדימה לא נמצאה.');
            exitToPractice();
            return;
          }
          const previewTopic = topics.find(t => t.id === previewQuestion.topicId);
          if (previewTopic && isEnglishPracticeTopic(previewTopic)) {
            Alert.alert('תרגול לא זמין', 'תרגול אנגלית הוסר כרגע מהאפליקציה.');
            exitToPractice();
            return;
          }
          if (!isAdminPreview && previewQuestion.validationStatus !== 'validated') {
            Alert.alert('שאלה לא זמינה', 'שאלה זו עדיין ממתינה לאישור מנהל ולכן אינה זמינה לתרגול.');
            exitToPractice();
            return;
          }
          if (!canAccessQuestion(previewQuestion, hasPremiumAccess)) {
            Alert.alert('פרימיום בלבד', 'השאלה הזו נעולה למנויי פרימיום.');
            // replace (not push): going back must not land on a session screen stuck on loading
            router.replace('/paywall');
            return;
          }
          if(cancelled||!mountedRef.current||useUserStore.getState().userId!==userId)return;
          if (!(await claimQuotaIfNeeded()) || cancelled) return;
          beginSession({
            targetId: targetId ?? previewQuestion.targetIds[0] ?? 'target_psychometric',
            topicId: previewQuestion.topicId,
            mode: challengeQuestionId ? effectiveMode : 'practice',
            questions: [previewQuestion],
          });
        })
        .catch((error: unknown) => {
          if (loadTimeout) clearTimeout(loadTimeout);
          if (cancelled) return;
          logger.error(
            'practiceSession:singleQuestionLoad',
            'טעינת שאלה בודדת נכשלה',
            error instanceof Error ? error.message : String(error),
          );
          setLoadError(true);
        });

      return cleanup;
    }

    if (isSimulation && templateId) {
      if (!hasPremiumAccess) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        router.replace('/paywall');
        return cleanup;
      }
      if (!canAccessMode('simulation', hasPremiumAccess, premiumConfig, practiceSettings.premiumOnlyModes)) {
        Alert.alert('פרימיום בלבד', 'מבחן זה נעול לפי הגדרות המנהל.');
        exitToPractice();
        return;
      }
      // Always refresh from Supabase before building a new simulation.
      // Seed/in-memory data may be stale even when it contains the same template id.
      startLoadTimeout();
      const loadSimulationSource = async () => {
        if (isAdminPreview) {
          await loadAdminData(true);
          const state = useAdminStore.getState();
          return { templates: state.templates, questions: state.questions };
        }

        await loadPublicData(true);
        const state = useAdminStore.getState();
        const currentTemplate = state.templates.find(item => item.id === templateId);
        if (!currentTemplate) throw new Error('תבנית המבחן לא נמצאה');
        const questions = await fetchQuestions({
          targetId: currentTemplate.targetId,
          status: 'validated',
        });
        return { templates: state.templates, questions };
      };

      loadSimulationSource()
        .then(source => {
          if (loadTimeout) clearTimeout(loadTimeout);
          if (cancelled) return;
          startSimulationPreview(source.templates, source.questions);
        })
        .catch((error: unknown) => {
          if (loadTimeout) clearTimeout(loadTimeout);
          if (cancelled) return;
          const message = error instanceof Error ? error.message : String(error);
          logger.error('practiceSession:simulationLoad', 'טעינת מבחן נכשלה', message);
          setLoadError(true);
        });
      return cleanup;
    }

    // FREE / ADAPTIVE PRACTICE MODE
    const limit = trainingLimit(questionLimit);
    if(!topicId||!topic){setLoadError(true);return cleanup;}
    const userLevel = getTopicLevel(topicId ?? '');
    if (topic && !canAccessTopic(topic, hasPremiumAccess, premiumConfig)) {
      Alert.alert('פרימיום בלבד', 'הנושא הזה נעול לפי הגדרות המנהל.');
      exitToPractice();
      return;
    }
    if (!canAccessMode(effectiveMode, hasPremiumAccess, premiumConfig, practiceSettings.premiumOnlyModes)) {
      Alert.alert('פרימיום בלבד', 'מצב התרגול הזה נעול לפי הגדרות המנהל.');
      exitToPractice();
      return;
    }

    startLoadTimeout();

    // A rejected fetch (network error) lands in .catch below and shows the loadError UI.
    fetchQuestions({ topicId, ...(targetId?{targetId}:{}), status: 'validated' }).then(async questions => {
      if (loadTimeout) clearTimeout(loadTimeout);
      if (cancelled) return;
      if (questions.length === 0) {
        Alert.alert('שגיאה', 'לא נמצאו שאלות לנושא זה');
        exitToPractice();
        return;
      }
      // Apply difficulty filter if provided
      let filtered = questions.filter(q => canAccessQuestion(q, hasPremiumAccess));
      if (filtered.length === 0) {
        Alert.alert('פרימיום בלבד', 'כל השאלות הזמינות לנושא הזה נעולות כרגע.');
        exitToPractice();
        return;
      }
      filtered = difficultyPool(filtered.filter(q => q.generalPracticeEligible !== false), difficulty);
      if (filtered.length === 0) {
        Alert.alert('אין שאלות בסינון הזה', 'בחר רמת קושי אחרת או את כל הרמות. לא שינינו את רמת הקושי שבחרת.');
        exitToPractice();
        return;
      }
      // Apply free user difficulty cap
      let questionPool = filtered;
      if (!hasPremiumAccess) {
        const maxFreeDifficulty = Math.min(
          Math.max(1, premiumConfig.freeUserMaxDifficulty),
          Math.max(1, practiceSettings.freeUserMaxDifficulty),
        );
        questionPool = questionPool.filter(q => q.difficulty <= maxFreeDifficulty);
        if (questionPool.length === 0) {
          Alert.alert('אין שאלות זמינות', `לא נמצאו שאלות עד רמת קושי ${maxFreeDifficulty}.`);
          exitToPractice();
          return;
        }
      }
      // Avoid showing exact/templated variants of essentially the same question
      // in one short session (e.g. identical vehicle problems with only numbers changed).
      questionPool = dedupePracticeQuestions(questionPool);

      // Apply free user question limit
      const effectiveLimit = getSessionQuestionLimit(
        limit,
        hasPremiumAccess,
        freePracticeLimit,
        premiumConfig,
        practiceSettings.premiumUserQuestionLimit,
      );
      // Option order is fixed by beginSession for every mode.
      let history: HistoryEntry[] = [];
      if (userId && !isAdminPreview) {
        const records = await Promise.race([loadUserSessionHistory(userId, 40).catch(() => []), new Promise<Awaited<ReturnType<typeof loadUserSessionHistory>>>(resolve => setTimeout(() => resolve([]), 1800))]);
        const localReports = await loadLocalTrainingReports(userId);
        const known = new Set(records.map(r => r.id));
        const combined = [...records.map(record => ({ id: record.id, date: record.completedAt, answers: record.answers })), ...localReports.filter(r=>r.kind==='practice'&&!known.has(r.id)).map(r=>({id:r.id,date:r.completedAt,answers:r.answers??[]}))].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
        history = combined.flatMap(record => record.answers.map(answer => ({ questionId: answer.questionId, isCorrect: answer.isCorrect, isSkipped: answer.isSkipped, date: record.date })));
      }
      if (cancelled) return;
      const prior = estimateAbility(topicPerformance[topicId ?? '']?.history ?? []).value;
      const ordered = prioritizeQuestions(shuffleArray(questionPool), history, effectiveMode === 'review', Date.now());
      const plan = starterRequested ? {questions:starterQuestions(ordered,effectiveLimit),candidates:[]} : buildTrainingPlan(ordered, effectiveLimit, effectiveMode === 'adaptive', prior);
      if (!plan.questions.length) {
        Alert.alert('אין שאלות זמינות', 'לא נמצאו שאלות מאושרות שמתאימות לבחירה. נסה נושא או רמה אחרים.');
        exitToPractice();
        return;
      }
      if (plan.questions.length < effectiveLimit) {
        Alert.alert('אימון קצר יותר', `נמצאו ${plan.questions.length} שאלות ייחודיות ברמה שבחרת, מתוך ${effectiveLimit}. האימון כולל רק שאלות מתאימות.`);
      }
      if(cancelled||!mountedRef.current||useUserStore.getState().userId!==userId)return;
      if (!(await claimQuotaIfNeeded()) || cancelled) return;
      beginSession({
        targetId: targetId ?? '',
        topicId: topicId ?? '',
        mode: effectiveMode,
        questions: plan.questions,
        adaptiveCandidates: plan.candidates,
        abilityPrior: prior,
        initialLevel: userLevel,
      });
    }).catch((error: unknown) => {
      if (loadTimeout) clearTimeout(loadTimeout);
      if (cancelled) return;
      logger.error(
        'practiceSession:loadQuestions',
        'טעינת שאלות נכשלה',
        error instanceof Error ? error.message : String(error),
      );
      setLoadError(true);
    });
    return cleanup;
  }, [rootNavigationReady, isLoaded, hasHydratedSession, hydratedOwner, hydrationFailed, sessionSourceKey, resumeSessionId, loadAttempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Active simulations are intentionally immutable snapshots.
  // Supabase/template edits apply to the next simulation only, preventing
  // mid-exam question replacement, section-boundary drift and timer mismatch.

  // Active practice sessions are immutable snapshots as well.
  // Content changes apply to the next session, never halfway through an attempt.

  // Full simulation timer. In simulations, answers/explanations are revealed only on the results screen.
  // Driven by a wall-clock deadline (not per-tick decrements), so background throttling or a
  // paused JS thread cannot extend the exam. Paused during rest breaks: the remaining time is
  // saved on cleanup and a new deadline is set when the next section starts.
  const finishSessionRef = useRef<() => void>(() => {});
  useEffect(()=>{
    if(!isSimulation||!session||session.id!==ownSessionIdRef.current||session.finalizedAt)return;
    const id=session.id;
    const tick=()=>{
      const active=usePracticeStore.getState().session;
      if(!active||active.id!==id||active.finalizedAt||ownerOfSource(active.sourceKey)!==useUserStore.getState().userId||finishingRef.current)return;
      const clock=active.simulation;if(!clock)return;
      const now=Date.now();
      if(clock.pausedUntilMs!==undefined){
        const left=secondsLeft(clock.pausedUntilMs,now);
        if(left>0){setRestCountdown(left);setCurrentSectionIdx(Math.max(0,clock.sectionIndex-1));setShowRestScreen(true);return;}
        const ended=endExamBreak(clock,now);updateSimulation(ended.clock,ended.questionStartedAtMs);
      }
      const live=usePracticeStore.getState().session?.simulation??clock;
      setShowRestScreen(false);setCurrentSectionIdx(live.sectionIndex);
      simulationDeadlineRef.current=live.deadlineMs;
      const remaining=secondsLeft(live.deadlineMs,now);
      simulationRemainingRef.current=remaining;setSimulationRemaining(remaining);
      if(!remaining)finishSessionRef.current();
    };
    const interval=setInterval(tick,250);
    simulationTimerRef.current=interval;tick();
    const sub=AppState.addEventListener('change',state=>{if(state==='active')tick();});
    return()=>{clearInterval(interval);sub.remove();};
  },[isSimulation,session?.id,ownSessionId]);

  // Speed mode timer (only in speed mode — showTimerInPractice shows timer but doesn't auto-skip)
  useEffect(() => {
    if (!isSpeedMode || !session || session.finalizedAt || session.id !== ownSessionIdRef.current || revealed || session.answers.some(a => a.questionId === session.questions[session.currentIndex]?.id)) return;
    const seconds = session.speedSecondsPerQuestion ?? Math.max(1, Number(practiceSettings.speedModeSecondsPerQuestion) || 60);
    const deadline = session.questionStartedAt.getTime() + seconds * 1000;
    const tick = () => {
      const current=usePracticeStore.getState().session;
      if(!current||current.id!==session.id||current.finalizedAt||current.questions[current.currentIndex]?.id!==currentQuestionId||ownerOfSource(current.sourceKey)!==useUserStore.getState().userId)return;
      const remaining = secondsLeft(deadline, Date.now());
      setTimer(remaining);
      if (!remaining) {
        if (timerRef.current) clearInterval(timerRef.current);
        handleTimeUp(currentQuestionId);
      }
    };
    timerRef.current = setInterval(tick, 1000);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') tick(); });
    tick();
    return () => { if (timerRef.current) clearInterval(timerRef.current); sub.remove(); };
  }, [session?.id, ownSessionId, currentQuestionId, revealed, handleTimeUp]); // eslint-disable-line react-hooks/exhaustive-deps

  // Non-speed timer display (counts up to SPEED_LIMIT for display only).
  // Skipped when the timer is hidden or in simulations so the screen doesn't re-render every second.
  const [practiceTimer, setPracticeTimer] = useState(0);
  useEffect(() => {
    if (!session || session.finalizedAt || isSpeedMode || isSimulation || !showTimer || revealed) return;
    const started = session.questionStartedAt.getTime();
    const tick = () => setPracticeTimer(Math.floor(elapsedMs(started, Date.now()) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [session?.id, session?.currentIndex, revealed, isSpeedMode, isSimulation, showTimer]);

  // Auto-advance after answer is revealed — also drives the live countdown banner
  useEffect(() => {
    if (!revealed || autoAdvanceDelay === 0 || session?.finalizedAt || session?.guidedStarter) return;
    setAutoAdvanceCountdown(autoAdvanceDelay);
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    autoAdvanceRef.current = setTimeout(() => {
      handleNext(currentQuestionId);
    }, autoAdvanceDelay * 1000);
    const countId = setInterval(() => {
      setAutoAdvanceCountdown(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => {
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
      clearInterval(countId);
    };
  }, [revealed, autoAdvanceDelay, currentQuestionId, session?.guidedStarter, session?.finalizedAt]);

  const handleSelect = (optId: string) => {
    const active=usePracticeStore.getState().session;
    if(!active||active.finalizedAt||active.id!==ownSessionIdRef.current||ownerOfSource(active.sourceKey)!==useUserStore.getState().userId||revealed||finishingRef.current||getCurrentQuestion()?.id!==currentQuestionId||active.answers.some(a=>a.questionId===currentQuestionId))return;
    recordSelection(optId);
    Haptics.selectionAsync();
    setSelectedId(optId);
  };

  const handleConfirm = () => {
    if (!selectedId || revealed || !session || finishingRef.current || getCurrentQuestion()?.id!==currentQuestionId) return;
    const activeSelection=usePracticeStore.getState().session?.selection;
    if(activeSelection?.questionId!==currentQuestionId||activeSelection.optionId!==selectedId)return;
    const clock=usePracticeStore.getState().session?.simulation;
    if(isSimulation&&clock?.pausedUntilMs!==undefined)return;
    if (isSimulation && examExpired(clock,Date.now())) { finishSessionRef.current(); return; }
    if (isSpeedMode && secondsLeft(session.questionStartedAt.getTime() + (session.speedSecondsPerQuestion ?? Math.max(1, Number(practiceSettings.speedModeSecondsPerQuestion) || 60))*1000, Date.now()) === 0) { handleTimeUp(currentQuestionId); return; }
    const question = claimQuestionAction();
    if (!question) return;
    if (!isSimulation && timerRef.current) clearInterval(timerRef.current);

    const { isCorrect } = submitAnswer(selectedId);
    if(useUserStore.getState().totalAnswered===0&&usePracticeStore.getState().session?.answers.length===1)trackGrowth('first_answer');

    if (isSimulation) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      Haptics.notificationAsync(
        isCorrect
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Error
      );
    }

    if (isSimulation) {
      resetQuestionState();
      advanceOrEnd();
      return;
    }

    setLastAnswerCorrect(isCorrect);
    setRevealed(true);

    // Only auto-show explanation if setting is on
    if (showExplanationAuto || session?.guidedStarter) {
      setShowExplanation(true);
      if (reducedMotion) {
        explanationAnim.setValue(1);
      } else {
        Animated.spring(explanationAnim, {
          toValue: 1,
          friction: 8,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      }
    }
  };

  const handleShowExplanation = () => {
    setShowExplanation(true);
    if (reducedMotion) {
      explanationAnim.setValue(1);
    } else {
      Animated.spring(explanationAnim, {
        toValue: 1,
        friction: 8,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }
  };

  const resetQuestionState = () => {
    setSelectedId(null);
    setRevealed(false);
    setLastAnswerCorrect(false);
    setShowExplanation(false);
    explanationAnim.setValue(0);
  };

  const handleSkip = () => {
    if (finishingRef.current || getCurrentQuestion()?.id!==currentQuestionId || (isSimulation && !examSettings.allowSkipInExam)) return;
    const clock=usePracticeStore.getState().session?.simulation;
    if(isSimulation&&clock?.pausedUntilMs!==undefined)return;
    if(isSimulation&&examExpired(clock,Date.now())){finishSessionRef.current();return;}
    const skippedQuestion = claimQuestionAction();
    if (!skippedQuestion) return;
    if (!isSimulation && timerRef.current) clearInterval(timerRef.current);
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    resetQuestionState();
    skipQuestion();
    if (effectiveMode === 'adaptive') {
      const activeSession = usePracticeStore.getState().session;
      if (!activeSession || activeSession.answers.length >= activeSession.questions.length) {
        finishSession();
        return;
      }
      if (!getAdaptiveNext()) finishSession();
      return;
    }

    advanceOrEnd();
  };

  const handleNext = (expectedId?:string) => {
    const active = usePracticeStore.getState().session;
    if (!active || active.finalizedAt || finishingRef.current || active.id!==ownSessionIdRef.current || ownerOfSource(active.sourceKey)!==useUserStore.getState().userId || (expectedId && active.questions[active.currentIndex]?.id !== expectedId) || !active.answers.some(a => a.questionId === active.questions[active.currentIndex]?.id)) return;
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    resetQuestionState();
    if (effectiveMode === 'adaptive') {
      const s = usePracticeStore.getState().session;
      if (!s || s.answers.length >= s.questions.length) {
        finishSession();
        return;
      }
      if (!getAdaptiveNext()) finishSession();
    } else {
      advanceOrEnd();
    }
  };

  const advanceOrEnd = () => {
    const active=usePracticeStore.getState().session;
    if(!active||active.id!==ownSessionIdRef.current||active.finalizedAt)return;
    const previous=active.simulation;
    const now=Date.now();
    if(previous&&examExpired(previous,now)){finishSessionRef.current();return;}
    const clock=previous?advanceExamClock(previous,active.currentIndex+1,now,previous.restSeconds??0):undefined;
    if(!nextQuestion(clock,clock?.pausedUntilMs??now)){finishSessionRef.current();return;}
    if(clock){
      if(clock.pausedUntilMs!==undefined){
        setCurrentSectionIdx(Math.max(0,clock.sectionIndex-1));setRestCountdown(secondsLeft(clock.pausedUntilMs,now));setShowRestScreen(true);
      }else setCurrentSectionIdx(clock.sectionIndex);
    }
  };

  const finishSession = async () => {
    if (finishingRef.current) return;
    const ownId = ownSessionIdRef.current;
    const current=usePracticeStore.getState().session;
    if (!ownId || !current || current.id!==ownId || ownerOfSource(current.sourceKey)!==useUserStore.getState().userId) return;
    finishingRef.current = true;
    setIsFinishing(true);
    setFinishSaveFailed(false);
    if (simulationTimerRef.current) clearInterval(simulationTimerRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    if (restTimerRef.current) clearInterval(restTimerRef.current);
    completeUnansweredAsSkipped();
    const finished = usePracticeStore.getState().session;
    if (!finished) { finishingRef.current = false; setIsFinishing(false); return; }
    const template = isSimulation ? templates.find(t => t.id === templateId) : undefined;
    const simulationPassingScore = Number(finished.simulation?.passingScore ?? template?.passingScore ?? examSettings.defaultPassingScore);
    const genericScores = calcAllScores(finished.answers);
    const correct = finished.answers.filter(a => a.isCorrect).length;
    const simulationScores = isSimulation
      ? calcSmartExamScore(
          finished.answers.map(answer => ({
            isCorrect: answer.isCorrect,
            timeSpent: answer.timeSpent,
            difficulty: answer.questionDifficulty,
            isSkipped: answer.isSkipped,
          })),
          simulationPassingScore,
        )
      : null;
    const rawAccuracyScore = finished.answers.length > 0
      ? Math.round((correct / finished.answers.length) * 100)
      : 0;
    const scores = simulationScores
      ? {
          ...genericScores,
          score: simulationScores.score,
          difficultyWeightedScore: simulationScores.difficultyWeightedScore,
          speedAdjustedScore: simulationScores.speedAdjustedScore,
          stabilityScore: simulationScores.stabilityScore,
          percentileRank: simulationScores.percentileRank,
        }
      : { ...genericScores, score: rawAccuracyScore };
    // Save session record to Supabase and admin store (only for authenticated users)
    const sessionRec = {
      id: finished.id,
      userId: userId,
      userName: userName || undefined,
      targetId: finished.targetId ?? targetId ?? '',
      topicId: finished.topicId ?? topicId ?? '',
      mode: finished.mode ?? effectiveMode,
      templateId: templateId ?? undefined,
      templateName: template?.name ?? undefined,
      totalQuestions: finished.answers.length,
      correctAnswers: correct,
      skippedQuestions: finished.answers.filter((a: any) => a.isSkipped).length,
      score: scores.score,
      timeSpentSeconds: finished.answers.reduce((s: number, a: any) => s + a.timeSpent, 0),
      startedAt: finished.startedAt.toISOString(),
      completedAt: finished.finalizedAt??new Date().toISOString(),
      answers: finished.answers.map((a: any) => ({
        questionId: a.questionId,
        selectedAnswerId: a.selectedAnswerId,
        correctAnswerId: finished.questions.find(q => q.id === a.questionId)?.correctAnswer,
        isCorrect: a.isCorrect,
        isSkipped: a.isSkipped ?? false,
        timeSpent: a.timeSpent,
        difficulty: a.questionDifficulty ?? 5,
        timeSpentMs: a.timeSpentMs,
        firstSelectionMs: a.firstSelectionMs,
        answerChanges: a.answerChanges,
      })),
    };
    // Persist the report and canonical retry record BEFORE attempting the network.
    const report={id:finished.id,userId,kind:'practice' as const,title:template?.name??topic?.name??'תרגול פסיכוטכני',topicId:finished.topicId,startedAt:sessionRec.startedAt,completedAt:sessionRec.completedAt,total:finished.answers.length,correct,skipped:sessionRec.skippedQuestions,score:scores.score,durationMs:Math.max(0,Date.parse(sessionRec.completedAt)-Date.parse(sessionRec.startedAt)),answers:finished.answers,canonicalSaved:false};
    const snapshotSaved=await persistCurrentPracticeSession();
    let locallySaved=false;
    let sessionPersisted=isAdminPreview;
    if(userId&&!isAdminPreview){
      locallySaved=await saveTrainingReport(report,sessionRec,true);
      if(useUserStore.getState().userId===userId){
        try{sessionPersisted=await addSessionRecord(sessionRec);}
        catch(error){logger.error('practiceSession:finish','שמירת הסשן נכשלה',error instanceof Error?error.message:String(error));}
      }
      const updated=await saveTrainingReport({...report,canonicalSaved:sessionPersisted},sessionPersisted?undefined:sessionRec);
      locallySaved=locallySaved||updated;
    }
    if(!isAdminPreview&&(sessionPersisted||locallySaved))await persistCompletedPracticeSession(finished);
    const sameOwner=useUserStore.getState().userId===userId&&usePracticeStore.getState().session?.id===finished.id;
    if(!sameOwner||!mountedRef.current)return;
    if(!isAdminPreview&&!sessionPersisted&&!locallySaved){
      // Never clear the only copy of an unsaved result.
      finishingRef.current=false;setIsFinishing(false);setFinishSaveFailed(true);
      if(!snapshotSaved)logger.warn('practiceSession:finish','שמירת הדוח המקומי נכשלה; הסשן עדיין בזיכרון');
      return;
    }
    endSession();
    logger.info('practiceSession:finish', `סשן הסתיים — ${correct}/${finished.answers.length} נכון, ציון: ${scores.score}`);
    if (!isAdminPreview && sessionPersisted && useUserStore.getState().userId===userId) {
      // Commit topic performance only after the canonical session was saved.
      // Abandoned/failed sessions must not alter accuracy, ELO or badges.
      // Skipped / unreached questions are not attempts and must not count as wrong answers.
      const attemptedAnswers = finished.answers.filter(answer => !answer.isSkipped);
      for (const answer of attemptedAnswers) {
        const answeredQuestion = finished.questions.find(question => question.id === answer.questionId);
        if (answeredQuestion) {
          recordAnswer(answeredQuestion.topicId, answeredQuestion.difficulty, answer.isCorrect);
        }
      }
      recordSession(correct, attemptedAnswers.length);

      const fastCorrect = finished.answers.filter(a => a.isCorrect && a.timeSpent < 10).length;
      if (fastCorrect >= 5) earnBadge('speed_master');

      if (simulationScores?.passed) earnBadge('simulation_pass');

      const completedTopicId = finished.topicId ?? topicId ?? '';
      if (completedTopicId) {
        const performance = useUserStore.getState().topicPerformance[completedTopicId];
        if (performance && performance.history.length >= 20) {
          const recent = performance.history.slice(-20);
          const recentAccuracy = recent.filter(entry => entry.isCorrect).length / recent.length;
          if (recentAccuracy >= 0.8) earnBadge('topic_complete');
        }
      }

      if (sessionPersisted && challengeId && challengeQuestionId) {
        const challenge = dailyChallenges.find(item => item.id === challengeId && item.questionId === challengeQuestionId);
        if (challenge) {
          await claimDailyChallengeBonus(challenge.id, challenge.bonusXp).catch(() => false);
        }
      }
    } else if (!isAdminPreview && !sessionPersisted) {
      Alert.alert(
        'שמירת ההתקדמות נכשלה',
        locallySaved ? 'הדוח נשמר במכשיר. ננסה לסנכרן אותו עם פתיחת ההיסטוריה כאשר החיבור יחזור.' : 'התוצאות מוצגות כעת, אך השמירה במכשיר ובחשבון לא הצליחה. בדוק את החיבור ואת שטח האחסון.'
      );
    }

    if(!mountedRef.current||useUserStore.getState().userId!==userId)return;
    router.replace({
      pathname: '/results',
      params: {
        sessionId: finished.id,
        topicId: finished.topicId ?? topicId ?? '',
        targetId: finished.targetId ?? targetId ?? '',
        score: scores.score,
        correct,
        total: finished.answers.length,
        timeSpent: finished.answers.reduce((s, a) => s + a.timeSpent, 0),
        percentile: scores.percentileRank,
        difficultyScore: scores.difficultyWeightedScore,
        speedScore: scores.speedAdjustedScore,
        stability: scores.stabilityScore,
        mode: finished.mode,
        templateId: templateId ?? '',
        passingScore: isSimulation ? String(simulationPassingScore) : '',
        passed: simulationScores ? String(simulationScores.passed) : '',
      },
    });
  };
  finishSessionRef.current = () => { void finishSession(); };

  const pausingRef=useRef(false);
  const handlePause = async () => {
    if(finishingRef.current||pausingRef.current)return;
    pausingRef.current=true;
    try{
      const saved=await persistCurrentPracticeSession();
      if(!saved){Alert.alert('השמירה במכשיר נכשלה','אפשר להמשיך באימון. בדוק את שטח האחסון לפני יציאה.');return;}
      if(!finishingRef.current)router.replace('/(tabs)');
    }finally{pausingRef.current=false;}
  };

  const handleQuit = () => {
    const quit = () => {
      if(finishingRef.current||usePracticeStore.getState().session?.id!==ownSessionIdRef.current)return;
      if (simulationTimerRef.current) clearInterval(simulationTimerRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
      if (restTimerRef.current) clearInterval(restTimerRef.current);
      discardSession();
      router.replace(isAdminPreview ? '/admin/simulation-builder' : '/(tabs)');
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm('לצאת מהתרגול? הסשן הנוכחי לא יישמר.')) quit();
      return;
    }
    Alert.alert('יציאה מהתרגול', 'האם לצאת? הסשן הנוכחי לא יישמר.', [
      { text: 'ביטול', style: 'cancel' },
      {
        text: 'יציאה',
        style: 'destructive',
        onPress: quit,
      },
    ]);
  };

  const handleToggleFavorite = (questionId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    toggleFavorite(questionId);
  };

  const handleOpenNote = (questionId: string) => {
    setNoteTargetId(questionId);
    setNoteText(notes[questionId] ?? '');
    setShowNoteModal(true);
  };

  const handleSaveNote = () => {
    if (!noteTargetId) return;
    setNote(noteTargetId, noteText);
    setShowNoteModal(false);
    setNoteTargetId(null);
  };

  // NOTE MODAL
  const noteModal = (
    <Modal
      visible={showNoteModal}
      transparent
      animationType="slide"
      onRequestClose={() => setShowNoteModal(false)}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.noteModal}>
          <Text style={styles.noteModalTitle}>📝 הערה לשאלה</Text>
          <TextInput
            style={styles.noteInput}
            value={noteText}
            onChangeText={setNoteText}
            placeholder="כתוב הערה..."
            placeholderTextColor="#475569"
            multiline
            numberOfLines={4}
            textAlign="right"
            autoFocus
          />
          <View style={styles.noteModalActions}>
            <Pressable
              onPress={() => setShowNoteModal(false)}
              style={styles.noteCancelBtn}
            >
              <Text style={styles.noteCancelText}>ביטול</Text>
            </Pressable>
            <Pressable
              onPress={handleSaveNote}
              style={styles.noteSaveBtn}
            >
              <Text style={styles.noteSaveText}>שמור</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  // REST SCREEN between simulation sections
  if (showRestScreen && session?.id===ownSessionIdRef.current && session?.sourceKey===sessionSourceKey && !isFinishing && !finishSaveFailed) {
    const template = templates.find(t => t.id === templateId);
    const nextSection = examSections[currentSectionIdx + 1];
    const nextTopic = nextSection ? topics.find(t => t.id === nextSection.topicId) : null;
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <LinearGradient colors={['#060912', '#1E1B4B', '#312E81']} style={styles.restScreen}>
          <Text style={styles.restIcon}>😴</Text>
          <Text style={styles.restTitle}>
            {template?.restScreenMessage ?? 'כל הכבוד! מנוחה קצרה לפני החלק הבא'}
          </Text>
          {nextTopic && (
            <Text style={styles.restNext}>
              החלק הבא: {nextTopic.icon} {nextTopic.name}
            </Text>
          )}
          <View style={styles.restCountdownWrap}>
            <Text style={styles.restCountdown}>{restCountdown}</Text>
            <Text style={styles.restCountdownLabel}>שניות</Text>
          </View>
          <Pressable
            onPress={() => {
              const active=usePracticeStore.getState().session;
              const snapshot=active?.simulation;
              if(!active||active.id!==ownSessionIdRef.current||active.finalizedAt||snapshot?.pausedUntilMs===undefined||finishingRef.current)return;
              const ended=endExamBreak(snapshot,Date.now());updateSimulation(ended.clock,ended.questionStartedAtMs);
              setShowRestScreen(false);setCurrentSectionIdx(snapshot.sectionIndex);
            }}
            style={styles.restSkipBtn}
          >
            <Text style={styles.restSkipText}>דלג על המנוחה ←</Text>
          </Pressable>
          <Pressable
            onPress={handleQuit}
            accessibilityRole="button"
            accessibilityLabel="יציאה מהמבחן"
            style={[styles.restSkipBtn, styles.restQuitBtn]}
          >
            <Text style={styles.restSkipText}>יציאה מהמבחן</Text>
          </Pressable>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  // Also covers a stale session in the store that this screen did not start.
  if (isFinishing || finishSaveFailed || resumeBlocked || resumeMissing || !session || session.id !== ownSessionIdRef.current || session.sourceKey!==sessionSourceKey) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loading}>
          {isFinishing ? (
            <Text style={styles.loadingText}>שומר תוצאות...</Text>
          ) : finishSaveFailed ? (<>
            <Text style={styles.loadingText}>לא ניתן לשמור כרגע. התוצאות נשארו באימון; אין צורך לענות שוב.</Text>
            <Pressable onPress={()=>finishSessionRef.current()} style={styles.loadErrorBtn}><Text style={styles.loadErrorBtnText}>נסה לשמור שוב</Text></Pressable>
          </>) : resumeMissing ? (<>
            <Text style={styles.loadingText}>האימון השמור הזה אינו זמין עוד. לא התחיל אימון חדש ולא נוצלה מכסת תרגול.</Text>
            <Pressable onPress={()=>router.replace('/(tabs)')} style={styles.loadErrorBtn}><Text style={styles.loadErrorBtnText}>חזרה לבית</Text></Pressable>
          </>) : resumeBlocked ? (<>
            <Text style={styles.loadingText}>קיים אימון שמור. חזור לבית כדי להמשיך בו, או בחר להתחיל אימון חדש במקומו.</Text>
            <Pressable onPress={()=>router.replace('/(tabs)')} style={styles.loadErrorBtn}><Text style={styles.loadErrorBtnText}>חזרה לבית</Text></Pressable>
            {!resumeSessionId&&<Pressable onPress={()=>{const active=usePracticeStore.getState().session;if(active&&ownerOfSource(active.sourceKey)===userId){discardSession();setLoadAttempt(v=>v+1);}}} style={styles.loadErrorBtn}><Text style={styles.loadErrorBtnText}>מחק את האימון השמור והתחל חדש</Text></Pressable>}
          </>) : loadError ? (
            <>
              <Text style={styles.loadingText}>{hydrationFailed?'לא ניתן לקרוא את האימון השמור מהמכשיר. נסה שוב; לא נמחק אימון קיים.':'לא ניתן לטעון שאלות. בדוק חיבור לאינטרנט.'}</Text>
              <Pressable onPress={() => {if(hydrationFailed)void hydrateSession(userId);else setLoadAttempt(value=>value+1);}} style={styles.loadErrorBtn}><Text style={styles.loadErrorBtnText}>נסה שוב</Text></Pressable>
              <Pressable onPress={exitToPractice} style={styles.loadErrorBtn}>
                <Text style={styles.loadErrorBtnText}>חזרה</Text>
              </Pressable>
            </>
          ) : (
            <Text style={styles.loadingText}>
              {isSimulation ? 'בונה מבחן חכם...' : 'טוען שאלות...'}
            </Text>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const question = getCurrentQuestion();
  if (!question) return null;

  // Adaptive mode jumps around the pool, so currentIndex is not the question's position.
  const isAdaptive = effectiveMode === 'adaptive';
  const currentAnswered = session.answers.some(a => a.questionId === question.id);
  const displayPosition = isAdaptive
    ? Math.min(session.questions.length, session.answers.length + (currentAnswered ? 0 : 1))
    : session.currentIndex + 1;
  const isLastQuestion = isAdaptive
    ? session.answers.length >= session.questions.length
    : session.currentIndex + 1 >= session.questions.length;
  const progress = displayPosition / session.questions.length;
  const correct = session.answers.filter(a => a.isCorrect).length;
  const live = summarizeBehavior(session.answers);
  const ability = estimateAbility(session.answers.map(a => ({ isCorrect: a.isCorrect, difficulty: a.questionDifficulty, isSkipped: a.isSkipped })), session.abilityPrior ?? 5);

  // Timer display values
  const displayTimer = isSimulation ? simulationRemaining : isSpeedMode ? timer : practiceTimer;
  const timerColor = isSpeedMode
    ? (timer <= 10 ? Colors.danger : timer <= 20 ? Colors.warning : Colors.success)
    : isSimulation
    ? (simulationRemaining <= 60 ? Colors.danger : simulationRemaining <= 180 ? Colors.warning : Colors.success)
    : Colors.textSecondary;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {noteModal}
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={handleQuit}
          accessibilityRole="button"
          accessibilityLabel="יציאה מהתרגול"
          style={styles.quitBtn}
        >
          <Text style={styles.quitText}>✕</Text>
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTopic} numberOfLines={1} ellipsizeMode="tail">
            {isSimulation && examSections.length > 1
              ? `${examSections[currentSectionIdx] ? topics.find(t => t.id === examSections[currentSectionIdx].topicId)?.name ?? 'תרגול' : 'תרגול'} (חלק ${currentSectionIdx + 1}/${examSections.length})`
              : (topic?.name ?? 'תרגול')}
          </Text>
          <Text style={styles.headerProgress}>
            {displayPosition} / {session.questions.length}
            {!isSimulation ? `  ✅ ${correct}` : ''}
          </Text>
        </View>

        {showTimer ? (
          <View style={[styles.timerBadge, isSimulation && styles.simulationTimerBadge, { borderColor: timerColor }]}>
            <Text style={[styles.timerText, { color: timerColor }]}>
              {isSimulation ? formatClock(displayTimer) : `${displayTimer}ש׳`}
            </Text>
          </View>
        ) : (
          <View style={{ width: 48 }} />
        )}
      </View>

      {!isAdminPreview && <Pressable accessibilityRole="button" onPress={handlePause} style={{ alignSelf: 'center', minHeight: 30, justifyContent: 'center', paddingHorizontal: 14 }}><Text style={{ color: Colors.primaryLight, fontFamily: FontFamily.medium, fontSize: 12 }}>שמור וצא{isSimulation || isSpeedMode ? ' · הזמן ממשיך' : ''}</Text></Pressable>}
      {/* Progress */}
      <View style={styles.progressWrap}>
        <ProgressBar
          progress={progress}
          color={topic?.color ?? Colors.primary}
          height={5}
        />
      </View>

      {!isSimulation && (
        <View style={{ paddingHorizontal: 14, paddingVertical: 4, gap: 5 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showLive }} onPress={() => setShowLive(v => !v)} style={{ minHeight: 32, justifyContent: 'center' }}>
            <Text style={{ color: Colors.primaryLight, fontFamily: FontFamily.bold, textAlign: 'right', fontSize: 13 }}>{showLive ? 'הסתר מדדים בזמן אמת' : 'הצג מדדים בזמן אמת'} · קושי {question.difficulty}/10</Text>
          </Pressable>
          {showLive && <View style={{ direction: 'ltr', flexDirection: 'row', gap: 6 }}>
            {[[ 'דיוק', live.accuracy === null ? '—' : `${live.accuracy}%` ], ['רצף נכון', String(live.streak)], ['זמן חציוני', live.medianMs === null ? '—' : `${Math.round(live.medianMs/1000)} שנ׳`], ...(isAdaptive ? [['מדד אימון', ability.attempts ? `${ability.value}/10` : '—']] : [])].map(([label,value]) => <View key={label} style={{ flex: 1, minWidth: 0, paddingVertical: 7, paddingHorizontal: 3, borderRadius: 10, backgroundColor: '#182238' }}><Text style={{ color: Colors.text, fontFamily: FontFamily.bold, textAlign: 'center', fontSize: 14 }}>{value}</Text><Text style={{ color: Colors.textSecondary, fontFamily: FontFamily.medium, textAlign: 'center', fontSize: 10 }}>{label}</Text></View>)}
          </View>}
        </View>
      )}
      {/* Question */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {session?.guidedStarter&&<View style={{padding:14,marginBottom:12,borderRadius:16,backgroundColor:'#17312C',gap:6}}><Text style={{fontFamily:FontFamily.bold,color:'#C7F4E5',textAlign:'right',writingDirection:'rtl'}}>אימון פתיחה · {session.questions.length} שאלות בקצב שלכם</Text><Text style={{fontFamily:FontFamily.regular,color:'#CBDED8',textAlign:'right',writingDirection:'rtl',lineHeight:22}}>{revealed?'קראו את ההסבר לפני המעבר לשאלה הבאה. כך לומדים גם מתשובה נכונה.':'בחרו תשובה ואז לחצו על אישור. אין ספירה לאחור; אפשר גם לדלג ולחזור להסבר בסיום.'}</Text></View>}
        <QuestionCard
          key={`question-card-${question.id}`}
          question={question}
          selectedId={selectedId}
          revealed={revealed}
          onSelect={handleSelect}
          stableOptions
        />

        {/* Favorite & note quick actions */}
        <View style={styles.quickActions}>
          <Pressable
            onPress={() => handleOpenNote(question.id)}
            style={[styles.quickBtn, notes[question.id] ? styles.quickBtnActive : null]}
          >
            <Text style={styles.quickBtnIcon}>📝</Text>
            <Text style={[styles.quickBtnLabel, notes[question.id] ? { color: Colors.primary } : null]}>
              {notes[question.id] ? 'עריכת הערה' : 'הוסף הערה'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleToggleFavorite(question.id)}
            style={[styles.quickBtn, favorites[question.id] ? styles.quickBtnFav : null]}
          >
            <Text style={styles.quickBtnIcon}>{favorites[question.id] ? '⭐' : '☆'}</Text>
            <Text style={[styles.quickBtnLabel, favorites[question.id] ? { color: '#F59E0B' } : null]}>
              {favorites[question.id] ? 'מסומן' : 'מועדף'}
            </Text>
          </Pressable>
        </View>

        {/* Show existing note inline */}
        {notes[question.id] ? (
          <View style={styles.noteDisplay}>
            <Text style={styles.noteDisplayLabel}>📝 ההערה שלך:</Text>
            <Text style={styles.noteDisplayText}>{notes[question.id]}</Text>
          </View>
        ) : null}

        {/* Explanation panel — either auto or manual */}
        {revealed && !showExplanation && !showExplanationAuto && (
          <Pressable
            onPress={handleShowExplanation}
            accessibilityRole="button"
            accessibilityLabel="הצגת הסבר לתשובה"
            style={({ pressed }) => [styles.showExplanationBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.showExplanationText}>הצג הסבר</Text>
          </Pressable>
        )}

        {showExplanation && (
          <Animated.View
            style={[
              styles.explanation,
              {
                opacity: explanationAnim,
                transform: [{ translateY: explanationAnim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
              },
            ]}
          >
            <LinearGradient
              colors={
                lastAnswerCorrect
                  ? ['rgba(52, 211, 153, 0.18)', 'rgba(10, 14, 28, 0.98)']
                  : ['rgba(248, 113, 113, 0.18)', 'rgba(10, 14, 28, 0.98)']
              }
              style={styles.explanationGrad}
            >
              <Text style={styles.explanationResult}>
                {lastAnswerCorrect ? '✅ נכון!' : '❌ לא נכון'}
              </Text>
              <Text style={styles.explanationTitle}>הסבר:</Text>
              {question.explanationImageUrl ? (
                <VisualImage
                  key={`explanation-image-${question.id}-${question.explanationImageUrl.length}`}
                  uri={question.explanationImageUrl}
                  style={styles.explanationImage}
                  resizeMode="contain"
                />
              ) : null}
              <Text style={[styles.explanationText, questionTextStyle(question.explanation)]}>{formatQuestionText(question.explanation)}</Text>
            </LinearGradient>
          </Animated.View>
        )}

        {revealed && !isSimulation && !session?.guidedStarter && (
          <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="session" />
        )}

        {/* Auto-advance countdown indicator */}
        {revealed && autoAdvanceDelay > 0 && !session?.guidedStarter && (
          <View style={styles.autoAdvanceBanner}>
            <Text style={styles.autoAdvanceText}>
              ממשיך אוטומטית עוד {autoAdvanceCountdown} שניות...
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Bottom actions */}
      <View style={[styles.actions, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
        {!revealed ? (
          <View style={styles.actionsRow}>
            {(!isSimulation || examSettings.allowSkipInExam) && (
              <Pressable
                onPress={handleSkip}
                accessibilityRole="button"
                accessibilityLabel="דילוג על השאלה"
                style={({ pressed }) => [styles.skipBtn, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.skipText}>דלג</Text>
              </Pressable>
            )}

            <Pressable
              onPress={handleConfirm}
              disabled={!selectedId}
              accessibilityRole="button"
              accessibilityLabel="אישור התשובה שנבחרה"
              accessibilityState={{ disabled: !selectedId }}
              style={({ pressed }) => [
                styles.confirmBtn,
                !selectedId && styles.confirmBtnDisabled,
                pressed && selectedId && { opacity: 0.9 },
              ]}
            >
              <LinearGradient
                colors={selectedId ? Colors.gradients.primary : ['#CBD5E1', '#94A3B8']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.confirmBtnGrad}
              >
                <Text style={styles.confirmText}>אשר תשובה</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => handleNext(currentQuestionId)}
            accessibilityRole="button"
            accessibilityLabel={isLastQuestion ? 'סיום התרגול וצפייה בתוצאות' : 'מעבר לשאלה הבאה'}
            style={({ pressed }) => [styles.nextBtn, pressed && { opacity: 0.9 }]}
          >
            <LinearGradient
              colors={Colors.gradients.primary}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.nextBtnGrad}
            >
              <Text style={styles.nextText}>
                {isLastQuestion
                  ? 'סיום וראה תוצאות 🏁'
                  : 'שאלה הבאה ←'}
              </Text>
            </LinearGradient>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },

  loading: { direction: 'ltr', flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  loadingText: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'right' },
  loadErrorBtn: { backgroundColor: Colors.primary, borderRadius: Radius.xl, paddingHorizontal: 28, paddingVertical: 14 },
  loadErrorBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },

  // Rest screen between simulation sections
  restScreen: { direction: 'ltr', flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  restIcon: { fontSize: 64, marginBottom: 20 },
  restTitle: { alignSelf: 'stretch',  fontFamily: FontFamily.bold, fontSize: FontSize.xl, color: '#fff', textAlign: 'right', lineHeight: 30, marginBottom: 12 },
  restNext: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.base, color: '#94A3B8', textAlign: 'right', marginBottom: 32 },
  restCountdownWrap: { direction: 'ltr', width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 24, borderWidth: 2, borderColor: Colors.primary },
  restCountdown: { fontFamily: FontFamily.heading, fontSize: 42, color: Colors.primary },
  restCountdownLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: '#94A3B8' },
  restSkipBtn: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: Radius.lg, paddingHorizontal: 20, paddingVertical: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  restSkipText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: '#fff' },
  restQuitBtn: { marginTop: 12, backgroundColor: 'transparent', borderColor: 'rgba(248,113,113,0.5)' },

  header: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  quitBtn: {
    direction: 'ltr',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quitText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.textSecondary },
  headerCenter: { direction: 'ltr', flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 6 },
  headerTopic: {
    alignSelf: 'stretch',
    width: '100%',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.text,
    textAlign: 'right',
  },
  headerProgress: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  timerBadge: {
    direction: 'ltr',
    width: 48,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },

  progressWrap: {
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    paddingHorizontal: 0,
  },

  scroll: { flex: 1 },
  scrollContent: {
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    padding: 16,
    paddingBottom: 24,
    gap: 14,
  },

  explanation: {
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    ...Shadow.md,
  },
  simulationTimerBadge: {
    width: 78,
  },
  explanationGrad: { padding: 18 },
  explanationResult: {
    fontFamily: FontFamily.heading,
    fontSize: FontSize.xl,
    color: Colors.text,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginBottom: 10,
  },
  explanationTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginBottom: 6,
  },
  explanationImage: {
    width: '100%',
    height: 230,
    borderRadius: Radius.lg,
    marginBottom: 10,
    backgroundColor: Colors.surfaceSecondary,
  },
  explanationText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.text,
    textAlign: 'right',
    writingDirection: 'rtl',
    lineHeight: 24,
  },

  showExplanationBtn: {
    direction: 'ltr',
    backgroundColor: Colors.primaryLighter,
    borderRadius: Radius.xl,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  showExplanationText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: Colors.primary,
  },

  autoAdvanceBanner: {
    direction: 'ltr',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  autoAdvanceText: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
  },

  actions: {
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    padding: 16,
    paddingBottom: 24,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  actionsRow: { direction: 'ltr', flexDirection: 'row-reverse', gap: 10, alignItems: 'stretch' },
  skipBtn: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    minHeight: 44,
  },
  skipText: { fontFamily: FontFamily.medium, fontSize: FontSize.base, color: Colors.textSecondary },
  confirmBtn: { flex: 1, borderRadius: Radius.xl, overflow: 'hidden', ...Shadow.primary },
  confirmBtnDisabled: { shadowOpacity: 0 },
  confirmBtnGrad: { direction: 'ltr', paddingVertical: 16, alignItems: 'center' },
  confirmText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },

  nextBtn: { borderRadius: Radius.xl, overflow: 'hidden', ...Shadow.primary },
  nextBtnGrad: { direction: 'ltr', paddingVertical: 18, alignItems: 'center' },
  nextText: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff' },

  quickActions: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    gap: 10,
  },
  quickBtn: {
    direction: 'ltr',
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    minHeight: 44,
  },
  quickBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLighter,
  },
  quickBtnFav: {
    borderColor: '#F59E0B',
    backgroundColor: '#FEF3C7',
  },
  quickBtnIcon: { fontSize: 16 },
  quickBtnLabel: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },

  noteDisplay: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  noteDisplayLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
    textAlign: 'right',
    marginBottom: 4,
  },
  noteDisplayText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.text,
    textAlign: 'right',
    lineHeight: 20,
  },

  // Note modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  noteModal: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
    padding: 24,
    gap: 16,
  },
  noteModalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: Colors.text,
    textAlign: 'right',
  },
  noteInput: {
    backgroundColor: Colors.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.text,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  noteModalActions: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    gap: 12,
  },
  noteCancelBtn: {
    direction: 'ltr',
    flex: 1,
    paddingVertical: 14,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  noteCancelText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.base,
    color: Colors.textSecondary,
  },
  noteSaveBtn: {
    direction: 'ltr',
    flex: 1,
    paddingVertical: 14,
    borderRadius: Radius.xl,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  noteSaveText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: '#fff',
  },
});
