import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Question, UserAnswer, SessionMode } from '../data/types';
import { computeAdaptiveLevel, PerformanceLevel } from '../utils/adaptive';
import { advanceAdaptive, elapsedMs } from '../utils/trainingEngine';
import { compactSnapshot, expandSnapshot, ownerOfSource, validExamClock } from '../utils/trainingSafety';
import {isCompletedSnapshot,normalizedElapsed} from '../utils/trainingReliability';
import { ensureSpatialVisualAssets, isSpatialQuestion } from '../utils/spatialVisualAssets';

// Option order is decided by the caller (admin shuffle setting in practice-session)
// and by QuestionCard (user shuffle setting) — never shuffled unconditionally here.
function normalizeSessionQuestion(question: Question): Question {
  return isSpatialQuestion(question) ? ensureSpatialVisualAssets(question) : question;
}

const LEGACY_SESSION_STORAGE_KEY = '@psychotechniplus/activePracticeSession';
const activeKey = (owner:string) => `${LEGACY_SESSION_STORAGE_KEY}:v2:${encodeURIComponent(owner)}`;
const completedKey=(owner:string)=>`@psychotechniplus/completedPracticeSession:v1:${encodeURIComponent(owner)}`;
let hydrationEpoch=0;
let hydration:{owner:string;promise:Promise<ActiveSession|null>}|null=null;

export type SimulationSnapshot = { deadlineMs: number; pausedUntilMs?: number; sectionIndex: number; restSeconds?: number; sections: Array<{ ruleId: string; ruleName: string; topicId: string; count: number; timeLimitSeconds: number; useAdaptive: boolean }>; passingScore: number };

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
  finalizedAt?: string;
}

interface PracticeState {
  session: ActiveSession | null;
  completedSession: ActiveSession | null;
  lastCompletedSessionId: string | null;
  hasHydratedSession: boolean;
  hydratedOwner: string | null;
  hydrationFailed: boolean;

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
  hydrateSession: (owner:string) => Promise<ActiveSession | null>;
  discardSession: () => void;
  refreshSessionQuestions: (questions: Question[]) => void;

  recordSelection: (optionId: string) => void;
  updateSimulation: (snapshot: SimulationSnapshot, questionStartedAtMs?:number) => void;
  submitAnswer: (selectedAnswerId: string) => {
    isCorrect: boolean;
    timeSpent: number;
    correctAnswerId: string;
  };

  skipQuestion: () => void;
  completeUnansweredAsSkipped: () => void;
  nextQuestion: (snapshot?: SimulationSnapshot, questionStartedAtMs?:number) => boolean;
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
  hydratedOwner: null,
  hydrationFailed:false,

  startSession: ({ targetId, topicId, mode, questions, initialLevel = 'beginner', sourceKey, adaptiveCandidates, abilityPrior, simulation, speedSecondsPerQuestion }) => {
    const owner=ownerOfSource(sourceKey);
    if(!owner||get().hydratedOwner!==owner||!get().hasHydratedSession||get().hydrationFailed||get().session||!questions.length)return;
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

  hydrateSession: (owner) => {
    if(!owner)return Promise.resolve(null);
    if(get().hydratedOwner===owner&&get().hasHydratedSession)return Promise.resolve(get().session);
    if(hydration?.owner===owner)return hydration.promise;
    const epoch=++hydrationEpoch;
    set({hydratedOwner:owner,hasHydratedSession:false,hydrationFailed:false,session:null,completedSession:null,lastCompletedSessionId:null});
    const promise=(async()=>{
      try{
        // Drain pending writes before reading this account's snapshot.
        await flushSnapshots();
        const key=activeKey(owner);
        // If the last device write failed, retain the newer in-memory copy
        // when the same account returns instead of restoring older answers.
        const hasUnsaved=failedSnapshots.has(key);
        const unsaved=failedSnapshots.get(key);
        let raw=hasUnsaved?(unsaved?compactSnapshot(unsaved):null):await AsyncStorage.getItem(key);
        let legacy=false;
        if(!raw&&!hasUnsaved){
          const candidate=await AsyncStorage.getItem(LEGACY_SESSION_STORAGE_KEY);
          if(candidate){
            try{const old=expandSnapshot(candidate) as ActiveSession;if(ownerOfSource(old?.sourceKey)===owner){raw=candidate;legacy=true;}}catch{}
          }
        }
        if(epoch!==hydrationEpoch||get().hydratedOwner!==owner)return null;
        if(!raw){set({hasHydratedSession:true});return null;}
        let parsed:ActiveSession;
        try{parsed=expandSnapshot(raw) as ActiveSession;}catch{
          // Preserve the unreadable snapshot instead of deleting the only copy.
          await AsyncStorage.setItem(activeKey(owner)+':recovery:'+Date.now(),raw);
          // Do not remove here: an overlapping hydration could have written
          // a newer value while the recovery backup was being created.
          if(epoch===hydrationEpoch&&get().hydratedOwner===owner)set({hasHydratedSession:true,session:null});
          return null;
        }
        const validQuestion=(q:Question)=>!!q&&typeof q.id==='string'&&q.id.length>0&&
          Number.isFinite(q.difficulty)&&q.difficulty>=1&&q.difficulty<=10&&Array.isArray(q.options)&&
          q.options.length>=2&&q.options.every(o=>o&&typeof o.id==='string')&&
          new Set(q.options.map(o=>o.id)).size===q.options.length&&q.options.some(o=>o.id===q.correctAnswer);
        const valid=parsed&&ownerOfSource(parsed.sourceKey)===owner&&typeof parsed.id==='string'&&
          ['practice','speed','simulation','review','adaptive'].includes(parsed.mode)&&
          Array.isArray(parsed.questions)&&parsed.questions.length>0&&parsed.questions.length<=500&&parsed.questions.every(validQuestion)&&
          new Set(parsed.questions.map(q=>q.id)).size===parsed.questions.length&&
          (!parsed.adaptiveCandidates||(Array.isArray(parsed.adaptiveCandidates)&&parsed.adaptiveCandidates.length<=500&&parsed.adaptiveCandidates.every(validQuestion)))&&
          Array.isArray(parsed.answers)&&parsed.answers.every(a=>a&&parsed.questions.some(q=>q.id===a.questionId)&&
            typeof a.isCorrect==='boolean'&&typeof a.isSkipped==='boolean'&&Number.isFinite(a.timeSpent)&&a.timeSpent>=0)&&
          new Set(parsed.answers.map(a=>a.questionId)).size===parsed.answers.length&&
          Number.isInteger(parsed.currentIndex)&&parsed.currentIndex>=0&&parsed.currentIndex<parsed.questions.length&&
          (parsed.mode!=='simulation'||validExamClock(parsed.simulation,parsed.questions.length));
        if(!valid){
          await AsyncStorage.setItem(activeKey(owner)+':recovery:'+Date.now(),raw);
          // The next explicit start replaces the backed-up invalid snapshot.
          if(epoch===hydrationEpoch&&get().hydratedOwner===owner)set({hasHydratedSession:true,session:null});
          return null;
        }
        // An interrupted cleanup must not reopen an already saved result and
        // apply its local progress counters a second time.
        const completed=await readCompletedPracticeSession(owner,parsed.id);
        if(epoch!==hydrationEpoch||get().hydratedOwner!==owner)return null;
        if(completed){
          set({hasHydratedSession:true,session:null,completedSession:completed,lastCompletedSessionId:completed.id});
          pendingSnapshots.set(key,null);void flushSnapshots();
          return null;
        }
        const restored:ActiveSession={...parsed,questions:parsed.questions.map(normalizeSessionQuestion),
          adaptiveCandidates:parsed.adaptiveCandidates?.map(normalizeSessionQuestion),
          startedAt:new Date(parsed.startedAt),questionStartedAt:new Date(parsed.questionStartedAt)};
        if(Number.isNaN(restored.startedAt.getTime()))restored.startedAt=new Date();
        if(Number.isNaN(restored.questionStartedAt.getTime()))restored.questionStartedAt=new Date();
        const current=restored.questions[restored.currentIndex];
        if(restored.selection&&(restored.selection.questionId!==current.id||!current.options.some(o=>o.id===restored.selection?.optionId)||!Number.isFinite(restored.selection.firstMs)||restored.selection.firstMs<0||!Number.isSafeInteger(restored.selection.changes)||restored.selection.changes<0))restored.selection=undefined;
        if(restored.finalizedAt&&!isCompletedSnapshot(restored,restored.id,owner,ownerOfSource))restored.finalizedAt=undefined;
        if(epoch!==hydrationEpoch||get().hydratedOwner!==owner)return null;
        set({hasHydratedSession:true,session:restored});
        if(legacy){
          // Do not erase the legacy copy until the owner-specific write succeeds.
          const saved=await persistCurrentPracticeSession();
          if(saved&&epoch===hydrationEpoch&&get().hydratedOwner===owner){
            try{const current=await AsyncStorage.getItem(LEGACY_SESSION_STORAGE_KEY);
            if(current===raw)await AsyncStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);}catch{}
          }
        }
        return restored;
      }catch{
        if(epoch===hydrationEpoch&&get().hydratedOwner===owner)set({hasHydratedSession:false,hydrationFailed:true,session:null});
        return null;
      }
    })().finally(()=>{if(hydration?.owner===owner&&epoch===hydrationEpoch)hydration=null;});
    hydration={owner,promise};
    return promise;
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
    if (!session || session.finalizedAt || !question || !question.options.some(o => o.id === optionId) || session.answers.some(a => a.questionId === question.id)) return;
    const previous = session.selection?.questionId === question.id ? session.selection : undefined;
    if (previous?.optionId === optionId) return;
    const selection = { questionId: question.id, optionId, firstMs: previous?.firstMs ?? normalizedElapsed(session.questionStartedAt.getTime(), Date.now()), changes: previous ? Math.min(10000,previous.changes + 1) : 0 };
    set({ session: { ...session, selection } });
  },

  updateSimulation: (snapshot, questionStartedAtMs) => {
    const { session } = get();
    if (session?.mode === 'simulation' && !session.finalizedAt && validExamClock(snapshot,session.questions.length)) set({ session: { ...session, simulation: snapshot, ...(questionStartedAtMs!==undefined?{questionStartedAt:new Date(questionStartedAtMs)}:{}) } });
  },

  submitAnswer: (selectedAnswerId) => {
    const { session } = get();
    if (!session || session.finalizedAt) return { isCorrect: false, timeSpent: 0, correctAnswerId: '' };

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
    const timeSpentMs = Math.min(86400000,elapsedMs(session.questionStartedAt.getTime(), Date.now()));
    const timeSpent = Math.round(timeSpentMs / 1000);
    const selection = session.selection?.questionId === question.id ? session.selection : undefined;

    const answer: UserAnswer = {
      questionId: question.id,
      selectedAnswerId,
      isCorrect,
      timeSpent,
      timeSpentMs,
      firstSelectionMs: selection ? Math.min(timeSpentMs,selection.firstMs) : undefined,
      answerChanges: selection?.changes,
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
    if (!session || session.finalizedAt) return;
    const question = session.questions[session.currentIndex];
    if (!question) return;
    if (session.answers.some(answer => answer.questionId === question.id)) return;
    const timeSpentMs = Math.min(86400000,elapsedMs(session.questionStartedAt.getTime(), Date.now()));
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
    const newLevel = session.adaptiveLevel;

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
    const now = Math.max(session.startedAt.getTime(),Date.now());
    const skippedAnswers = session.questions
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => !answeredIds.has(question.id))
      .map(({ question, index }) => ({
        questionId: question.id,
        selectedAnswerId: '',
        isCorrect: false,
        timeSpent: index === session.currentIndex
          ? Math.round(normalizedElapsed(session.questionStartedAt.getTime(),now)/1000)
          : 0,
        isSkipped: true,
        questionDifficulty: question.difficulty,
      }));
    if (session.finalizedAt) return;
    set(state => ({
      session: state.session
        ? { ...state.session, answers: [...state.session.answers, ...skippedAnswers], finalizedAt: new Date(now).toISOString() }
        : null,
    }));
  },

  nextQuestion: (snapshot, questionStartedAtMs) => {
    const { session } = get();
    if (!session || session.finalizedAt || !session.answers.some(a=>a.questionId===session.questions[session.currentIndex]?.id)) return false;
    if(snapshot&&!validExamClock(snapshot,session.questions.length))return false;
    const next = session.currentIndex + 1;
    if (next >= session.questions.length) return false;
    set(state => ({
      session: state.session
        ? { ...state.session, currentIndex: next, questionStartedAt: new Date(questionStartedAtMs??Date.now()), selection: undefined, ...(snapshot?{simulation:snapshot}:{}) }
        : null,
    }));
    return true;
  },

  // Choose from the authorized, frozen candidate snapshot, never from a live edit.
  getAdaptiveNext: () => {
    const { session } = get();
    if (!session || session.finalizedAt) return false;
    const next = advanceAdaptive(session.questions, session.adaptiveCandidates ?? session.questions, session.answers, session.currentIndex, session.abilityPrior ?? 5);
    if (!next) return false;
    set({ session: { ...session, questions: next.questions, currentIndex: next.index, questionStartedAt: new Date(), selection: undefined } });
    return true;
  },

  endSession: () => {
    const { session } = get();
    if (!session||!session.finalizedAt) return null;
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

// Keep only the latest finalized, owner-bound result. Do not retain unused
// adaptive candidates or administrator preview question snapshots.
const completedWrites=new Map<string,Promise<boolean>>();
export async function persistCompletedPracticeSession(session:ActiveSession):Promise<boolean>{
  const owner=ownerOfSource(session.sourceKey);
  if(!owner||session.sourceKey?.split('|')[9]!=='user'||!isCompletedSnapshot(session,session.id,owner,ownerOfSource))return false;
  // A delayed write for an earlier session cannot replace a newer result.
  const previous=completedWrites.get(owner)??Promise.resolve(false);
  const next=previous.catch(()=>false).then(async()=>{
    try{
      const raw=await AsyncStorage.getItem(completedKey(owner));
      if(raw){
        let saved:ActiveSession|null=null;
        try{saved=expandSnapshot(raw) as ActiveSession;}catch{}
        if(saved&&saved.id!==session.id&&ownerOfSource(saved.sourceKey)===owner&&Date.parse(saved.finalizedAt??'')>Date.parse(session.finalizedAt??''))return false;
      }
      await AsyncStorage.setItem(completedKey(owner),compactSnapshot({...session,adaptiveCandidates:undefined}));return true;
    }catch{return false;}
  });
  completedWrites.set(owner,next);
  void next.finally(()=>{if(completedWrites.get(owner)===next)completedWrites.delete(owner);});
  return next;
}
export async function readCompletedPracticeSession(owner:string,id:string):Promise<ActiveSession|null>{
  if(!owner||!id)return null;
  try{
    const raw=await AsyncStorage.getItem(completedKey(owner));if(!raw)return null;
    const parsed=expandSnapshot(raw) as ActiveSession;
    if(!isCompletedSnapshot(parsed,id,owner,ownerOfSource))return null;
    if(parsed.sourceKey?.split('|')[9]!=='user'||!parsed.questions.every(q=>q&&typeof q.questionText==='string'&&Array.isArray(q.options)&&q.options.some(o=>o?.id===q.correctAnswer)&&Number.isFinite(q.difficulty)))return null;
    if(!parsed.answers.every(a=>a&&typeof a.isCorrect==='boolean'&&typeof a.isSkipped==='boolean'&&Number.isFinite(a.timeSpent)&&Number.isFinite(a.questionDifficulty)))return null;
    if(parsed.mode==='simulation'&&!validExamClock(parsed.simulation,parsed.questions.length))return null;
    return {...parsed,questions:parsed.questions.map(normalizeSessionQuestion),startedAt:new Date(parsed.startedAt),questionStartedAt:new Date(parsed.questionStartedAt)};
  }catch{return null;}
}
const pendingSnapshots = new Map<string,ActiveSession|null>();
const failedSnapshots = new Map<string,ActiveSession|null>();
const lastWrite = new Map<string,boolean>();
let persistence:Promise<void>|null=null;
function flushSnapshots():Promise<void>{
  if(persistence)return persistence;
  persistence=Promise.resolve().then(async()=>{
    while(pendingSnapshots.size){
      const next=pendingSnapshots.entries().next().value;
      if(!next)break;
      const [key,snapshot]=next;
      pendingSnapshots.delete(key);
      try{
        if(snapshot)await AsyncStorage.setItem(key,compactSnapshot(snapshot));
        else await AsyncStorage.removeItem(key);
        lastWrite.set(key,true);failedSnapshots.delete(key);
      }catch{lastWrite.set(key,false);if(!pendingSnapshots.has(key))failedSnapshots.set(key,snapshot);}
    }
  }).finally(()=>{persistence=null;if(pendingSnapshots.size)void flushSnapshots();});
  return persistence;
}
export async function persistCurrentPracticeSession():Promise<boolean>{
  const state=usePracticeStore.getState();
  if(!state.hydratedOwner||!state.hasHydratedSession||state.hydrationFailed)return false;
  const key=activeKey(state.hydratedOwner);
  if(state.session&&ownerOfSource(state.session.sourceKey)!==state.hydratedOwner)return false;
  pendingSnapshots.set(key,state.session);
  do{await flushSnapshots();}while(persistence||pendingSnapshots.has(key));
  return lastWrite.get(key)===true;
}
usePracticeStore.subscribe((state,previous)=>{
  if(state.session===previous.session||!state.hydratedOwner||!state.hasHydratedSession||state.hydrationFailed)return;
  if(state.session&&ownerOfSource(state.session.sourceKey)!==state.hydratedOwner)return;
  // Switching identities does not delete the previous owner's active session.
  if(!state.session&&state.hydratedOwner!==previous.hydratedOwner)return;
  pendingSnapshots.set(activeKey(state.hydratedOwner),state.session);
  void flushSnapshots();
});
