/**
/**
 * PHOTO FINISH PRO AI — Smart Judge Workspace Service
 * World Athletics Rule 18, 19, 25 & 26 Compliant.
 * 
 * Provides:
 * - Scoped athlete list loading for assigned events.
 * - Offline queue management with UUIDs and idempotency.
 * - Live multi-judge collaborative auditing and optimistic locking.
 * - Real-time tie-breaking & ranking (Rule 25 Countback & Rule 26 Vertical).
 * - Official certification workflow (Draft -> In-Progress -> Official Certified).
 */

import {
  judgesAssignmentService,
  JudgeAssignment
} from './judgesAssignmentService';
import { 
  fieldEventService 
} from './fieldEventService';
import { 
  competitionsService 
} from './competitionsService';
import { 
  FieldEventCompetition, 
  FieldAthleteScore, 
  FieldAttempt, 
  VerticalHeightTrial 
} from '../types/athletics';
import { syncQueueService } from './syncQueueService';
import { resultsLifecycleService } from './resultsLifecycleService';

export interface OfflineAttemptQueueItem {
  id: string;
  assignmentId: string;
  disciplineId: string;
  competitionId: string;
  athleteId: string;
  type: 'distance_attempt' | 'vertical_trial' | 'track_result';
  payload: any;
  timestamp: number;
  synced: boolean;
}

/**
 * نوع الرسالة الخادمية لمحاولات الميدان — يُخزَّن في الطابور الدائم الموحد
 * (photo_finish_sync_v1) ويُنقل إلى /api/sync/ingest مع إقرار خادمي (ack).
 * المرحلة 4: لم يبقَ طابور شبحي — flushOfflineQueue ينقل فعلاً ولا يعلّم
 * "متزامن" إلا بعد إقرار دفتر الخادم.
 */
export const FIELD_RESULT_SYNC_TYPE = 'FIELD_RESULT_SYNC';

export interface WorkspaceSessionState {
  activeAssignment: JudgeAssignment | null;
  judgeAssignments: JudgeAssignment[];
  currentCompetitionId: string;
  fieldCompetition: FieldEventCompetition | null;
  isOffline: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string;
  isFieldMode: boolean;
  concurrencyLockHolder?: string;
}

const STORAGE_OFFLINE_QUEUE_KEY = 'pfp_judge_offline_queue_v1';
const STORAGE_SYNCED_TIME_KEY = 'pfp_judge_last_synced_v1';

// Pre-seeded athletes for field demonstrations when no online entries are linked yet
export const SEED_HORIZONTAL_ATHLETES: FieldAthleteScore[] = [
  {
    athleteId: 'ath_hj_101',
    athleteName: 'محمد علي بوراس',
    bibNumber: 101,
    clubName: 'مولودية سعيدة (MCS)',
    order: 1,
    attempts: [
      { attemptNumber: 1, resultType: 'valid', measurementMeters: 5.42, wind: 0.8, timestamp: Date.now() - 600000 },
      { attemptNumber: 2, resultType: 'valid', measurementMeters: 5.61, wind: 1.2, timestamp: Date.now() - 400000 },
    ],
    bestValidMeasurement: 5.61,
    secondBestMeasurement: 5.42,
    rank: 1,
    status: 'active'
  },
  {
    athleteId: 'ath_hj_102',
    athleteName: 'أحمد عمر زيان',
    bibNumber: 102,
    clubName: 'وفاق سعيدة (WBS)',
    order: 2,
    attempts: [
      { attemptNumber: 1, resultType: 'valid', measurementMeters: 5.18, wind: -0.4, timestamp: Date.now() - 600000 },
    ],
    bestValidMeasurement: 5.18,
    secondBestMeasurement: 0,
    rank: 3,
    status: 'active'
  },
  {
    athleteId: 'ath_hj_103',
    athleteName: 'يوسف خالد بوعمامة',
    bibNumber: 103,
    clubName: 'شباب ألعاب القوى عين الحجر',
    order: 3,
    attempts: [
      { attemptNumber: 1, resultType: 'foul', measurementMeters: 0, timestamp: Date.now() - 600000 },
      { attemptNumber: 2, resultType: 'valid', measurementMeters: 5.32, wind: 0.2, timestamp: Date.now() - 400000 },
    ],
    bestValidMeasurement: 5.32,
    secondBestMeasurement: 0,
    rank: 2,
    status: 'active'
  },
  {
    athleteId: 'ath_hj_104',
    athleteName: 'عبد القادر بلحاج',
    bibNumber: 104,
    clubName: 'نادي الحساسنة لألعاب القوى',
    order: 4,
    attempts: [],
    bestValidMeasurement: 0,
    secondBestMeasurement: 0,
    rank: 4,
    status: 'active'
  }
];

export const SEED_VERTICAL_ATHLETES: FieldAthleteScore[] = [
  {
    athleteId: 'ath_vj_201',
    athleteName: 'سفيان بن دحمان',
    bibNumber: 201,
    clubName: 'مولودية سعيدة (MCS)',
    order: 1,
    attempts: [],
    verticalTrials: [
      { heightMeters: 1.80, cleared: true, attemptsCount: 1, trials: ['O'] },
      { heightMeters: 1.85, cleared: true, attemptsCount: 2, trials: ['X', 'O'] },
      { heightMeters: 1.90, cleared: true, attemptsCount: 1, trials: ['O'] },
      { heightMeters: 1.95, cleared: false, attemptsCount: 3, trials: ['X', 'X', 'X'] },
    ],
    bestValidMeasurement: 1.90,
    secondBestMeasurement: 0,
    rank: 1,
    status: 'active'
  },
  {
    athleteId: 'ath_vj_202',
    athleteName: 'رضا قاسمي',
    bibNumber: 202,
    clubName: 'أولمبي سيدي بوبكر',
    order: 2,
    attempts: [],
    verticalTrials: [
      { heightMeters: 1.80, cleared: true, attemptsCount: 1, trials: ['O'] },
      { heightMeters: 1.85, cleared: true, attemptsCount: 1, trials: ['O'] },
      { heightMeters: 1.90, cleared: true, attemptsCount: 3, trials: ['X', 'X', 'O'] },
      { heightMeters: 1.95, cleared: false, attemptsCount: 3, trials: ['X', 'X', 'X'] },
    ],
    bestValidMeasurement: 1.90,
    secondBestMeasurement: 0,
    rank: 2,
    status: 'active'
  },
  {
    athleteId: 'ath_vj_203',
    athleteName: 'إبراهيم شريف',
    bibNumber: 203,
    clubName: 'نادي ألعاب القوى يوب',
    order: 3,
    attempts: [],
    verticalTrials: [
      { heightMeters: 1.80, cleared: true, attemptsCount: 1, trials: ['O'] },
      { heightMeters: 1.85, cleared: false, attemptsCount: 3, trials: ['X', 'X', 'X'] },
    ],
    bestValidMeasurement: 1.80,
    secondBestMeasurement: 0,
    rank: 3,
    status: 'active'
  }
];

export const SEED_THROWS_ATHLETES: FieldAthleteScore[] = [
  {
    athleteId: 'ath_th_301',
    athleteName: 'حمزة عثماني',
    bibNumber: 301,
    clubName: 'مولودية سعيدة (MCS)',
    order: 1,
    attempts: [
      { attemptNumber: 1, resultType: 'valid', measurementMeters: 16.45, timestamp: Date.now() - 500000 },
      { attemptNumber: 2, resultType: 'valid', measurementMeters: 17.10, timestamp: Date.now() - 300000 },
      { attemptNumber: 3, resultType: 'foul', measurementMeters: 0, timestamp: Date.now() - 100000 },
    ],
    bestValidMeasurement: 17.10,
    secondBestMeasurement: 16.45,
    rank: 1,
    status: 'active'
  },
  {
    athleteId: 'ath_th_302',
    athleteName: 'بلال مهدية',
    bibNumber: 302,
    clubName: 'أمل دير الحمر',
    order: 2,
    attempts: [
      { attemptNumber: 1, resultType: 'valid', measurementMeters: 15.80, timestamp: Date.now() - 500000 },
      { attemptNumber: 2, resultType: 'foul', measurementMeters: 0, timestamp: Date.now() - 300000 },
      { attemptNumber: 3, resultType: 'valid', measurementMeters: 16.25, timestamp: Date.now() - 100000 },
    ],
    bestValidMeasurement: 16.25,
    secondBestMeasurement: 15.80,
    rank: 2,
    status: 'active'
  },
  {
    athleteId: 'ath_th_303',
    athleteName: 'طارق بوخاري',
    bibNumber: 303,
    clubName: 'وفاق سعيدة (WBS)',
    order: 3,
    attempts: [
      { attemptNumber: 1, resultType: 'foul', measurementMeters: 0, timestamp: Date.now() - 500000 },
      { attemptNumber: 2, resultType: 'valid', measurementMeters: 14.95, timestamp: Date.now() - 300000 },
    ],
    bestValidMeasurement: 14.95,
    secondBestMeasurement: 0,
    rank: 3,
    status: 'active'
  }
];

export class SmartJudgeWorkspaceService {
  private listeners: Set<() => void> = new Set();
  private onlineStatus: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private legacyQueueMigrated = false;

  constructor() {
    this.migrateLegacyQueue();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.onlineStatus = true;
        void this.flushOfflineQueue();
        this.notify();
      });
      window.addEventListener('offline', () => {
        this.onlineStatus = false;
        this.notify();
      });
    }
    // واجهة الميدان تتحدث تلقائياً عند أي إقرار/رصيد جديد من الطابور الموحد
    syncQueueService.subscribe(() => this.notify());
  }

  /**
   * ترحيل صامت صديق للبيانات: طابور localStorage الشبحي القديم
   * (pfp_judge_offline_queue_v1) كان يعلّم العناصر "متزامنة" دون إرسال.
   * ننقل أي عنصر غير مُزامن إلى الطابور الموحد الدائم ثم نحذف المفتاح القديم.
   */
  public migrateLegacyQueue(force = false): void {
    if (this.legacyQueueMigrated && !force) return;
    if (typeof localStorage === 'undefined') return;
    try {
      const stored = localStorage.getItem(STORAGE_OFFLINE_QUEUE_KEY);
      if (!stored) {
        this.legacyQueueMigrated = true;
        return;
      }
      const legacy: OfflineAttemptQueueItem[] = JSON.parse(stored);
      if (Array.isArray(legacy)) {
        for (const item of legacy) {
          if (item && !item.synced) {
            syncQueueService.enqueue({
              _msgId: `FRS-${item.id}`,
              type: FIELD_RESULT_SYNC_TYPE,
              payload: {
                kind: item.type,
                assignmentId: item.assignmentId,
                disciplineId: item.disciplineId,
                competitionId: item.competitionId,
                athleteId: item.athleteId,
                payload: item.payload,
                timestamp: item.timestamp,
                migratedFrom: 'pfp_judge_offline_queue_v1',
              },
            });
          }
        }
      }
      localStorage.removeItem(STORAGE_OFFLINE_QUEUE_KEY);
    } catch {
      /* لا نُفشل الإقلاع بسبب ترحيل الشبح القديم */
    }
    this.legacyQueueMigrated = true;
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    this.listeners.forEach(fn => fn());
  }

  public isOnline(): boolean {
    return this.onlineStatus;
  }

  public getPendingQueueCount(): number {
    return syncQueueService.pendingByType(FIELD_RESULT_SYNC_TYPE);
  }

  public getLastSyncedTime(): string {
    if (typeof localStorage === 'undefined') return 'الآن';
    return localStorage.getItem(STORAGE_SYNCED_TIME_KEY) || new Date().toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' });
  }

  // ════════════════════════════════════════════════════════════════════════════
  // 1. RESOLVE & LOAD EVENT COMPETITION FOR AN ASSIGNMENT
  // ════════════════════════════════════════════════════════════════════════════

  /**
   * تحميل/إنشاء منافسة ميدانية لتكليف حكم.
   * خيار defaultAthletes (إضافي آمن): يسمح للنمط المستقل Standalone بحقن
   * عدائيه المحليين بدل البيانات التجريبية — يمنع تلوث النمط المستقل
   * ببيانات تجريبية وفق مبدأ الرؤية «لا تستخدم بيانات وهمية في الإنتاج».
   */
  public async loadEventForAssignment(
    assignment: JudgeAssignment,
    options?: { defaultAthletes?: FieldAthleteScore[] }
  ): Promise<FieldEventCompetition> {
    const compId = assignment.competitionId || competitionsService.getActiveCompetitionId();
    const disciplineId = assignment.disciplineId;
    const category = assignment.disciplineCategory || 'jumps_horizontal';

    // Try finding existing competition in fieldEventService
    let eventComp = await fieldEventService.getEventByCompetitionAndDiscipline(compId, disciplineId);

    if (!eventComp) {
      // العزل بالتصميم: تكليفات النمط المستقل لا تُبذر عدائين تجريبيين أبداً —
      // حتى عند غياب الحقن أو فراغ قائمته (مساحة بلا عدائين = مساحة فارغة صادقة)
      const isStandalone = assignment.assignmentRole === 'standalone' || compId.startsWith('STW-');

      // Pick seed athletes matching discipline type — أو العدائين المحقون من النمط المستقل
      let defaultAthletes = isStandalone ? [] : SEED_HORIZONTAL_ATHLETES;
      if (!isStandalone && category === 'jumps_vertical') defaultAthletes = SEED_VERTICAL_ATHLETES;
      else if (!isStandalone && category === 'throws') defaultAthletes = SEED_THROWS_ATHLETES;
      if (options?.defaultAthletes && options.defaultAthletes.length > 0) {
        defaultAthletes = options.defaultAthletes;
      }

      eventComp = await fieldEventService.getOrCreateEvent({
        competitionId: compId,
        disciplineId,
        name: assignment.disciplineNameAr,
        disciplineType: category === 'jumps_vertical' ? 'high_jump' : category === 'throws' ? 'shot_put' : 'long_jump',
        gender: assignment.gender || 'M',
        category: assignment.categoryAge || 'SENIOR',
        venue: assignment.venue,
        defaultAthletes: JSON.parse(JSON.stringify(defaultAthletes))
      });
    }

    return eventComp;
  }

  // ════════════════════════════════════════════════════════════════════════════
  // 2. RECORDING ATTEMPTS & OFFLINE QUEUE
  // ════════════════════════════════════════════════════════════════════════════

  public async recordDistanceAttempt(params: {
    eventCompetitionId: string;
    assignment: JudgeAssignment;
    athleteId: string;
    athleteBib?: number;
    attempt: FieldAttempt;
  }): Promise<FieldEventCompetition | null> {
    const queueId = `q_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;

    // المرحلة 4: التخزين الدائم في الطابور الموحد (IndexedDB) — يستمر عبر
    // الإقلاعات الباردة ويُنقل إلى دفتر الخادم بإقرار (ack) لا بتعليم صامت.
    syncQueueService.enqueue({
      _msgId: `FRS-${queueId}`,
      type: FIELD_RESULT_SYNC_TYPE,
      payload: {
        kind: 'distance_attempt',
        assignmentId: params.assignment.id,
        disciplineId: params.assignment.disciplineId,
        competitionId: params.assignment.competitionId,
        athleteId: params.athleteId,
        payload: params.attempt,
        timestamp: Date.now(),
      },
    });

    // Log judge activity
    judgesAssignmentService.logJudgeActivity({
      competitionId: params.assignment.competitionId,
      assignmentId: params.assignment.id,
      judgeId: params.assignment.judgeId,
      judgeName: params.assignment.judgeName,
      judgeRole: params.assignment.taskTitleAr,
      disciplineId: params.assignment.disciplineId,
      actionType: 'RECORD_ATTEMPT',
      athleteId: params.athleteId,
      athleteBib: params.athleteBib,
      attemptNumber: params.attempt.attemptNumber,
      newValue: params.attempt.resultType === 'valid' ? `${params.attempt.measurementMeters}م` : params.attempt.resultType,
      windReading: params.attempt.wind
    });

    // Update in-memory / IndexedDB field event
    const updated = await fieldEventService.recordDistanceAttempt(
      params.eventCompetitionId,
      params.athleteId,
      params.attempt
    );

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_SYNCED_TIME_KEY, new Date().toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' }));
    }

    this.notify();
    return updated;
  }

  public async recordVerticalTrial(params: {
    eventCompetitionId: string;
    assignment: JudgeAssignment;
    athleteId: string;
    athleteBib?: number;
    heightTrial?: VerticalHeightTrial;
    heightMeters?: number;
    trialResult?: 'O' | 'X' | '—';
  }): Promise<FieldEventCompetition | null> {
    const heightTrial: VerticalHeightTrial = params.heightTrial || {
      heightMeters: params.heightMeters || 1.80,
      cleared: params.trialResult === 'O',
      attemptsCount: 1,
      trials: [params.trialResult || 'O']
    };

    const queueId = `q_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;

    // المرحلة 4: الطابور الموحد الدائم بإقرار خادمي (انظر recordDistanceAttempt)
    syncQueueService.enqueue({
      _msgId: `FRS-${queueId}`,
      type: FIELD_RESULT_SYNC_TYPE,
      payload: {
        kind: 'vertical_trial',
        assignmentId: params.assignment.id,
        disciplineId: params.assignment.disciplineId,
        competitionId: params.assignment.competitionId,
        athleteId: params.athleteId,
        payload: heightTrial,
        timestamp: Date.now(),
      },
    });

    judgesAssignmentService.logJudgeActivity({
      competitionId: params.assignment.competitionId,
      assignmentId: params.assignment.id,
      judgeId: params.assignment.judgeId,
      judgeName: params.assignment.judgeName,
      judgeRole: params.assignment.taskTitleAr,
      disciplineId: params.assignment.disciplineId,
      actionType: 'CHANGE_HEIGHT',
      athleteId: params.athleteId,
      athleteBib: params.athleteBib,
      newValue: `${heightTrial.heightMeters}م: ${heightTrial.trials?.join(' ')}`
    });

    const updated = await fieldEventService.recordVerticalTrial(
      params.eventCompetitionId,
      params.athleteId,
      heightTrial
    );

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_SYNCED_TIME_KEY, new Date().toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' }));
    }

    this.notify();
    return updated;
  }

  // ════════════════════════════════════════════════════════════════════════════
  // 3. FLUSH OFFLINE QUEUE — المرحلة 4: تدفق حقيقي نحو دفتر الخادم
  // ════════════════════════════════════════════════════════════════════════════

  /**
   * تدفق الطابور الموحد إلى /api/sync/ingest مع دفتر إلغاء تكرار خادمي.
   * العناصر لا تُعتبر "متزامنة" إلا بعد قبول الخادم أو الإبلاغ عن تكرارها
   * (نفس دلالات الإقرار التي يعمل بها طابور رسائل السباق) — لم يبقَ أي
   * تعليم صامت بلا نقل.
   */
  public async flushOfflineQueue(): Promise<{ syncedCount: number }> {
    const res = await syncQueueService.flush(true);
    const syncedCount = res.accepted + res.duplicates;

    if (syncedCount > 0 && typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_SYNCED_TIME_KEY, new Date().toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' }));
    }
    this.notify();
    return { syncedCount };
  }

  // ════════════════════════════════════════════════════════════════════════════
  // 4. CERTIFY EVENT RESULTS (Chief Judge)
  // ════════════════════════════════════════════════════════════════════════════

  public async certifyResults(params: {
    eventCompetitionId: string;
    chiefJudgeId: string;
    chiefJudgeName: string;
    assignment: JudgeAssignment;
  }): Promise<FieldEventCompetition | null> {
    if (!params.assignment.permissions?.canCertify && !params.assignment.task.includes('chief')) {
      throw new Error('ليست لديك صلاحية اعتماد النتائج الرسمية لهذا التخصص.');
    }

    const certified = await fieldEventService.certifyCompetition(
      params.eventCompetitionId,
      params.chiefJudgeId,
      params.chiefJudgeName
    );

    judgesAssignmentService.logJudgeActivity({
      competitionId: params.assignment.competitionId,
      assignmentId: params.assignment.id,
      judgeId: params.chiefJudgeId,
      judgeName: params.chiefJudgeName,
      judgeRole: params.assignment.taskTitleAr,
      disciplineId: params.assignment.disciplineId,
      actionType: 'CERTIFY_EVENT',
      newValue: 'اعتماد رسمي نهائي ومقفل'
    });

    // المرحلة 5: أثر الاعتماد يُسجّل في سجل دورة الحياة الموحد (صيغة واحدة لكل التخصصات)
    if (certified) {
      try {
        resultsLifecycleService.recordExternalTransition(
          {
            kind: 'field_event',
            id: params.eventCompetitionId,
            competitionId: params.assignment.competitionId,
          },
          'certify',
          'awaiting_certification',
          'official_certified',
          { id: params.chiefJudgeId, name: params.chiefJudgeName, role: 'chief_judge' },
        );
      } catch { /* التدقيق الموحد لا يُعطّل الاعتماد الأصلي */ }
    }

    this.notify();
    return certified;
  }
}

export const smartJudgeWorkspaceService = new SmartJudgeWorkspaceService();
