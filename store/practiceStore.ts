import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Question, UserAnswer, SessionMode } from '../data/types';
import { computeAdaptiveLevel, PerformanceLevel } from '../utils/adaptive';
import { advanceAdaptive, elapsedMs } from '../utils/trainingEngine';
import { ensureSpatialVisualAssets, isSpatialQuestion } from '../utils/spatialVisualAssets';

// Option order is decided by the caller (admin shuffle setting in practice-session)
// and by QuestionCard (user shuffle setting) — never shuffled unconditionally here.
function normalizeSessionQuestion(question: Question): Question {
  return isSpatialQuestion(question) ? ensureSpatialVisualAssets(question) : question;
}

const ACTIVE_SESSION_STORAGE_KEY = '@psychotechniplus/activePracticeSession';

export type SimulationSnapshot = { deadlineMs: number; pausedUntilMs?: number; sectionIndex: number; sections: Array<{ ruleId: string; ruleName: string; topicId: string; count: number; timeLimitSeconds: number; useAdaptive: boolean }>; passingScore: number };

export interface ActiveSession {
  id: string;
  targetId: string;
  topicId: string;
  mode: SessionMode;
  questions: Question[];
  currentIndex: number;
  answers: UserAnswer[];
  startedAt: Date;
  questionStartedAt: Date;
  adaptiveLevel: PerformanceLevel;
  sourceKey?: string;
  adaptiveCandidates?: Question[];
  abilityPrior?: number;
  selection?: { questionId: string; optionId: string; firstMs: number; changes: number };
  simulation?: SimulationSnapshot;
  speedSecondsPerQuestion?: number;
}

interface PracticeState {
  session: ActiveSession | null;
  completedSession: ActiveSession | null;
  lastCompletedSessionId: string | null;
  hasHydratedSession: boolean;

  startSession: (config: {
    targetId: string;
    topicId: string;
    mode: SessionMode;
    questions: Question[];
    initialLevel?: PerformanceLevel;
    sourceKey?: string;
    adaptiveCandidates?: Question[];
    abilityPrior?: number;
    simulation?: SimulationSnapshot;
    speedSecondsPerQuestion?: number;
  }) => void;
  hydrateSession: () => Promise<ActiveSession | null>;
  discardSession: () => void;
  refreshSessionQuestions: (questions: Question[]) => void;

  recordSelection: (optionId: string) => void;
  updateSimulation: (snapshot: SimulationSnapshot) => void;
  submitAnswer: (selectedAnswerId: string) => {
    isCorrect: boolean;
    timeSpent: number;
    correctAnswerId: string;
  };

  skipQuestion: () => void;
  completeUnansweredAsSkipped: () => void;
  nextQuestion: () => boolean;
  endSession: () => ActiveSession | null;
  getCurrentQuestion: () => Question | null;
  getAnswerForCurrent: () => UserAnswer | undefined;
  getAdaptiveNext: () => boolean;
}

export const usePracticeStore = create<PracticeState>((set, get) => ({
  session: null,
  completedSession: null,
  lastCompletedSessionId: null,
  hasHydratedSession: false,

  startSession: ({ targetId, topicId, mode, questions, initialLevel = 'beginner', sourceKey, adaptiveCandidates, abilityPrior, simulation, speedSecondsPerQuestion }) => {
    const now = new Date();
    const normalizedQuestions = questions.map(normalizeSessionQuestion);
    set({
      completedSession: null,
      lastCompletedSessionId: null,
      session: {
        id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        targetId,
        topicId,
        mode,
        questions: normalizedQuestions,
        currentIndex: 0,
        answers: [],
        startedAt: now,
        questionStartedAt: now,
        adaptiveLevel: initialLevel,
        sourceKey,
        adaptiveCandidates: adaptiveCandidates?.map(normalizeSessionQuestion),
        abilityPrior,
        simulation,
        speedSecondsPerQuestion,
      },
    });
  },

  hydrateSession: async () => {
    if (get().hasHydratedSession) return get().session;
    try {
      const raw = await AsyncStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
      if(get().hasHydratedSession) return get().session;
      if (!raw) {
        set({ hasHydratedSession: true });
        return null;
      }
      const parsed = JSON.parse(raw) as ActiveSession;
      const valid = parsed
        && typeof parsed.id === 'string'
        && Array.isArray(parsed.questions)
        && parsed.questions.length > 0
        && Array.isArray(parsed.answers)
        && new Set(parsed.questions.map(q => q.id)).size === parsed.questions.length
        && parsed.answers.every(a => parsed.questions.some(q => q.id === a.questionId))
        && new Set(parsed.answers.map(a => a.questionId)).size === parsed.answers.length
        && Number.isInteger(parsed.currentIndex)
        && parsed.currentIndex >= 0
        && parsed.currentIndex < parsed.questions.length;
      if (!valid) {
        await AsyncStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
        set({ hasHydratedSession: true, session: null });
        return null;
      }
      const restored: ActiveSession = {
        ...parsed,
        questions: parsed.questions.map(normalizeSessionQuestion),
        startedAt: new Date(parsed.startedAt),
        questionStartedAt: new Date(parsed.questionStartedAt),
        adaptiveCandidates: Array.isArray(parsed.adaptiveCandidates) ? parsed.adaptiveCandidates.map(normalizeSessionQuestion) : undefined,
      };
      if (Number.isNaN(restored.questionStartedAt.getTime())) restored.questionStartedAt = new Date();
      if (Number.isNaN(restored.startedAt.getTime())) restored.startedAt = new Date();
      set({ hasHydratedSession: true, session: restored });
      return restored;
    } catch {
      if(get().hasHydratedSession) return get().session;
      await AsyncStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY).catch(() => null);
      set({ hasHydratedSession: true, session: null });
      return null;
    }
  },

  discardSession: () => {
    set({ session: null });
  },

  refreshSessionQuestions: (questions) => {
    const { session } = get();
    if (!session || questions.length === 0) return;

    const normalizedQuestions = questions.map(normalizeSessionQuestion);
    const incomingById = new Map(normalizedQuestions.map(question => [question.id, question]));
    const answeredIds = new Set(session.answers.map(answer => answer.questionId));
    const oldCurrentId = session.questions[session.currentIndex]?.id;

    const mergedExisting = session.questions
      .map(question => incomingById.get(question.id) ?? (answeredIds.has(question.id) ? question : null))
      .filter((question): question is Question => Boolean(question));

    const existingIds = new Set(mergedExisting.map(question => question.id));
    const additions = normalizedQuestions.filter(question => !existingIds.has(question.id));
    const nextQuestions = [...mergedExisting, ...additions];
    if (nextQuestions.length === 0) return;

    let nextIndex = nextQuestions.findIndex(question => question.id === oldCurrentId);
    if (nextIndex === -1) nextIndex = Math.min(session.currentIndex, nextQuestions.length - 1);
    const nextCurrentId = nextQuestions[nextIndex]?.id;

    set({
      session: {
        ...session,
        questions: nextQuestions,
        currentIndex: nextIndex,
        questionStartedAt: nextCurrentId !== oldCurrentId ? new Date() : session.questionStartedAt,
      },
    });
  },

  recordSelection: (optionId) => {
    const { session } = get();
    const question = session?.questions[session.currentIndex];
    if (!session || !question || !question.options.some(o => o.id === optionId) || session.answers.some(a => a.questionId === question.id)) return;
    const previous = session.selection?.questionId === question.id ? session.selection : undefined;
    if (previous?.optionId === optionId) return;
    const selection = { questionId: question.id, optionId, firstMs: previous?.firstMs ?? elapsedMs(session.questionStartedAt.getTime(), Date.now()), changes: previous ? previous.changes + 1 : 0 };
    set({ session: { ...session, selection } });
  },

  updateSimulation: (snapshot) => {
    const { session } = get();
    if (session?.mode === 'simulation') set({ session: { ...session, simulation: snapshot } });
  },

  submitAnswer: (selectedAnswerId) => {
    const { session } = get();
    if (!session) return { isCorrect: false, timeSpent: 0, correctAnswerId: '' };

    const question = session.questions[session.currentIndex];
    if (!question) return { isCorrect: false, timeSpent: 0, correctAnswerId: '' };
    const existing = session.answers.find(answer => answer.questionId === question.id);
    if (existing) {
      return {
        isCorrect: existing.isCorrect,
        timeSpent: existing.timeSpent,
        correctAnswerId: question.correctAnswer,
      };
    }
    if (!question.options.some(o => o.id === selectedAnswerId)) return { isCorrect: false, timeSpent: 0, correctAnswerId: '' };
    const isCorrect = question.correctAnswer === selectedAnswerId;
    const timeSpentMs = elapsedMs(session.questionStartedAt.getTime(), Date.now());
    const timeSpent = Math.round(timeSpentMs / 1000);
    const selection = session.selection?.questionId === question.id ? session.selection : undefined;

    const answer: UserAnswer = {
      questionId: question.id,
      selectedAnswerId,
      isCorrect,
      timeSpent,
      timeSpentMs,
      firstSelectionMs: selection?.firstMs,
      answerChanges: selection?.changes ?? 0,
      isSkipped: false,
      questionDifficulty: question.difficulty,
    };

    // Update adaptive level based on session performance so far
    const updatedAnswers = [...session.answers, answer];
    const history = updatedAnswers.filter(a => !a.isSkipped).map(a => ({ isCorrect: a.isCorrect, difficulty: a.questionDifficulty }));
    const newLevel = computeAdaptiveLevel(history, session.adaptiveLevel);

    set(state => ({
      session: state.session
        ? { ...state.session, answers: updatedAnswers, adaptiveLevel: newLevel }
        : null,
    }));

    return { isCorrect, timeSpent, correctAnswerId: question.correctAnswer };
  },

  skipQuestion: () => {
    const { session } = get();
    if (!session) return;
    const question = session.questions[session.currentIndex];
    if (!question) return;
    if (session.answers.some(answer => answer.questionId === question.id)) return;
    const timeSpentMs = elapsedMs(session.questionStartedAt.getTime(), Date.now());
    const timeSpent = Math.round(timeSpentMs / 1000);
    const answer: UserAnswer = {
      questionId: question.id,
      selectedAnswerId: '',
      isCorrect: false,
      timeSpent,
      timeSpentMs,
      isSkipped: true,
      questionDifficulty: question.difficulty,
    };
    const updatedAnswers = [...session.answers, answer];
    const history = updatedAnswers.filter(a => !a.isSkipped).map(a => ({
      isCorrect: a.isCorrect,
      difficulty: a.questionDifficulty,
    }));
    const newLevel = computeAdaptiveLevel(history, session.adaptiveLevel);

    set(state => ({
      session: state.session
        ? { ...state.session, answers: updatedAnswers, adaptiveLevel: newLevel }
        : null,
    }));
  },

  completeUnansweredAsSkipped: () => {
    const { session } = get();
    if (!session) return;
    const answeredIds = new Set(session.answers.map(answer => answer.questionId));
    const now = Date.now();
    const skippedAnswers = session.questions
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => !answeredIds.has(question.id))
      .map(({ question, index }) => ({
        questionId: question.id,
        selectedAnswerId: '',
        isCorrect: false,
        timeSpent: index === session.currentIndex
          ? Math.max(0, Math.round((now - session.questionStartedAt.getTime()) / 1000))
          : 0,
        isSkipped: true,
        questionDifficulty: question.difficulty,
      }));
    if (skippedAnswers.length === 0) return;
    set(state => ({
      session: state.session
        ? { ...state.session, answers: [...state.session.answers, ...skippedAnswers] }
        : null,
    }));
  },

  nextQuestion: () => {
    const { session } = get();
    if (!session) return false;
    const next = session.currentIndex + 1;
    if (next >= session.questions.length) return false;
    set(state => ({
      session: state.session
        ? { ...state.session, currentIndex: next, questionStartedAt: new Date(), selection: undefined }
        : null,
    }));
    return true;
  },

  // Choose from the authorized, frozen candidate snapshot, never from a live edit.
  getAdaptiveNext: () => {
    const { session } = get();
    if (!session) return false;
    const next = advanceAdaptive(session.questions, session.adaptiveCandidates ?? session.questions, session.answers, session.currentIndex, session.abilityPrior ?? 5);
    if (!next) return false;
    set({ session: { ...session, questions: next.questions, currentIndex: next.index, questionStartedAt: new Date(), selection: undefined } });
    return true;
  },

  endSession: () => {
    const { session } = get();
    if (!session) return null;
    set(state => ({
      lastCompletedSessionId: state.session?.id ?? null,
      completedSession: state.session,
      session: null,
    }));
    return session;
  },

  getCurrentQuestion: () => {
    const { session } = get();
    if (!session) return null;
    return session.questions[session.currentIndex] ?? null;
  },

  getAnswerForCurrent: () => {
    const { session } = get();
    if (!session) return undefined;
    const q = session.questions[session.currentIndex];
    return session.answers.find(a => a.questionId === q?.id);
  },
}));

let lastPersistedSession: ActiveSession | null = null;
let pendingSnapshot: {session:ActiveSession|null;remove:boolean}|null=null;
let persistence: Promise<boolean>|null=null;
function flushSnapshots():Promise<boolean>{
  if(persistence)return persistence;
  persistence=(async()=>{
    let ok=true;
    while(pendingSnapshot){
      const snapshot=pendingSnapshot; pendingSnapshot=null;
      try{
        if(snapshot.session)await AsyncStorage.setItem(ACTIVE_SESSION_STORAGE_KEY,JSON.stringify(snapshot.session));
        else if(snapshot.remove)await AsyncStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
        ok=true;
      }catch{ok=false;}
    }
    return ok;
  })().finally(()=>{persistence=null;if(pendingSnapshot)void flushSnapshots();});
  return persistence;
}
export async function persistCurrentPracticeSession():Promise<boolean>{
  const state=usePracticeStore.getState();
  pendingSnapshot={session:state.session,remove:state.hasHydratedSession};
  return flushSnapshots();
}
usePracticeStore.subscribe(state=>{
  if(state.session===lastPersistedSession)return;
  lastPersistedSession=state.session;
  pendingSnapshot={session:state.session,remove:state.hasHydratedSession};
  void flushSnapshots();
});
