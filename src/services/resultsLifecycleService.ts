/**
 * PHOTO FINISH PRO AI — Unified Results Lifecycle Service (Stage 5)
 * =================================================================
 * دورة حياة نتائج موحدة: خدمة واحدة تحكم انتقال كل كيانات النتائج
 * (أحداث الميدان، نتائج الضاحية/المضمار، تخصصات مكتب المنافسات، الأوراق
 * الرقمية) عبر آلة حالات قانونية واحدة مع سجل تدقيق موحد، بدل ست آلات
 * متوازية متفرقة كان كل منها يخزن حالته وتدقيقه بصيغة مختلفة.
 *
 * المبادئ:
 * - لا استبدال هجومي: المحركات الأصلية تبقى مصدر الحقيقة المحلي، والخدمة
 *   تعمل عبر محوّلات (adapters) تستدعي بدائياتها القائمة (certifyCompetition،
 *   lockResults/certifyResults…) — صفر كسر للمسارات القائمة.
 * - جدول التوحيد (mapNativeResultsStatus) يترجم أي حالة أصلية إلى مرحلة
 *   قانونية واحدة للعرض والتقارير.
 * - كل انتقال يُسجَّل في سجل تدقيق موحد بصيغة واحدة (localStorage
 *   pfp_results_lifecycle_v1) — بديل الصيغ الأربع المتضاربة.
 * - النشر (publish) يفعّل أخيراً الأنابيب اليتيمة: شريط النتائج المعتمدة
 *   (pfp_certified_ticker_results) + بث RESULTS_CERTIFIED.
 */

import {
  ResultsEntityRef,
  ResultsLifecycleAction,
  ResultsLifecycleActor,
  ResultsLifecycleStage,
  ResultsTransitionEvent,
  ResultsOfficialSignatures,
  mapNativeResultsStatus,
  isLegalStageTransition,
  ACTION_ALLOWED_ROLES,
  MIN_REASON_LENGTH,
} from '../types/resultsLifecycle';
import { fieldEventService } from './fieldEventService';
import { chiefJudgeControlService } from './chiefJudgeControlService';
import { realtimeBroadcastService } from './realtimeBroadcastService';

// ─── المحوّلات ───────────────────────────────────────────────────────────────

export interface ResultsLifecycleAdapter {
  kind: ResultsEntityRef['kind'];
  /** قراءة المرحلة القانونية الحالية من الحالة الأصلية */
  getStage(ref: ResultsEntityRef): Promise<ResultsLifecycleStage | null>;
  /**
   * تطبيق الفعل على المحرك الأصلي. يُستدعى بعد اجتياز فحص القانونية والدور.
   * أعِد pvNumber إن ولّده المحرك.
   */
  apply(
    ref: ResultsEntityRef,
    action: ResultsLifecycleAction,
    actor: ResultsLifecycleActor,
    reason?: string,
    signatures?: ResultsOfficialSignatures,
  ): Promise<{ pvNumber?: string } | null>;
}

/** محوّل أحداث الميدان — يعمل عبر بدائيات fieldEventService العامة */
const fieldEventAdapter: ResultsLifecycleAdapter = {
  kind: 'field_event',
  async getStage(ref) {
    const comp = await fieldEventService.getCompetitionById(ref.id);
    if (!comp) return null;
    return mapNativeResultsStatus(comp.status);
  },
  async apply(ref, action, actor) {
    const comp = await fieldEventService.getCompetitionById(ref.id);
    if (!comp) return null;
    switch (action) {
      case 'start': {
        const started = { ...comp, status: 'in_progress' as const, updatedAt: Date.now() };
        await fieldEventService.persistCompetition(started);
        return {};
      }
      case 'submit_for_review': {
        const submitted = { ...comp, status: 'completed' as const, updatedAt: Date.now() };
        await fieldEventService.persistCompetition(submitted);
        return {};
      }
      case 'certify': {
        const certified = await fieldEventService.certifyCompetition(ref.id, actor.id, actor.name);
        return certified ? {} : null;
      }
      case 'reopen': {
        const reopened = { ...comp, status: 'in_progress' as const, updatedAt: Date.now() };
        await fieldEventService.persistCompetition(reopened);
        return {};
      }
      case 'publish':
        // الحالة الأصلية تبقى 'official' — أثر النشر يُسجَّل في سجل الخدمة الموحد
        return {};
      default:
        return null;
    }
  },
};

/** محوّل نتائج الضاحية/المضمار — يعمل عبر chiefJudgeControlService */
const xcResultsAdapter: ResultsLifecycleAdapter = {
  kind: 'xc_results',
  async getStage(ref) {
    if (typeof chiefJudgeControlService.getCompetitionResultStatus !== 'function') return null;
    return mapNativeResultsStatus(chiefJudgeControlService.getCompetitionResultStatus(ref.id));
  },
  async apply(ref, action, actor, reason) {
    switch (action) {
      case 'submit_for_review':
        chiefJudgeControlService.setCompetitionResultStatus(ref.id, 'under_review');
        return {};
      case 'certify':
        return chiefJudgeControlService.certifyResults(ref.id, actor.id, actor.name) ? {} : null;
      case 'reopen':
        // unlockResults يفرض سبباً ≥ 5 أحرف ويكتب تدقيق ChiefJudgeLockAudit الخاص به
        return chiefJudgeControlService.unlockResults(ref.id, actor.id, actor.name, reason || '') ? {} : null;
      case 'publish':
        return {};
      default:
        return null;
    }
  },
};

// ─── الخدمة ──────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'pfp_results_lifecycle_v1';
const TICKER_KEY = 'pfp_certified_ticker_results';
const MAX_LOG_ENTRIES = 1000;
const MAX_TICKER_ITEMS = 30;

export interface PublishMeta {
  competitionTitle?: string;
  discipline?: string;
  athlete?: string;
  club?: string;
  mark?: string;
  wind?: string;
  isRecord?: boolean;
}

export class ResultsLifecycleService {
  private adapters = new Map<ResultsEntityRef['kind'], ResultsLifecycleAdapter>();
  private listeners = new Set<() => void>();
  private transitionLog: ResultsTransitionEvent[] = [];
  private logLoaded = false;

  constructor() {
    this.registerAdapter(fieldEventAdapter);
    this.registerAdapter(xcResultsAdapter);
  }

  // ── المحوّلات ──

  public registerAdapter(adapter: ResultsLifecycleAdapter): void {
    this.adapters.set(adapter.kind, adapter);
  }

  // ── قراءة المرحلة ──

  public async getStage(ref: ResultsEntityRef): Promise<ResultsLifecycleStage | null> {
    const adapter = this.adapters.get(ref.kind);
    if (adapter) {
      try {
        const stage = await adapter.getStage(ref);
        if (stage) return stage;
      } catch { /* الرجوع لسجل الخدمة */ }
    }
    const last = this.getHistory(ref)[0];
    return last ? last.to : null;
  }

  // ── فحص القانونية ──

  public async canTransition(
    ref: ResultsEntityRef,
    action: ResultsLifecycleAction,
    actor: ResultsLifecycleActor,
    reason?: string,
  ): Promise<{ allowed: boolean; reason?: string }> {
    const adapter = this.adapters.get(ref.kind);
    if (!adapter) return { allowed: false, reason: `لا يوجد محوّل لنوع الكيان: ${ref.kind}` };

    const stage = await this.getStage(ref);
    if (!stage) return { allowed: false, reason: 'الكيان غير موجود' };

    if (!isLegalStageTransition(stage, action)) {
      return { allowed: false, reason: `انتقال غير قانوني: ${stage} + ${action}` };
    }

    const roles = ACTION_ALLOWED_ROLES[action];
    if (!roles.includes(actor.role)) {
      return { allowed: false, reason: `الدور «${actor.role}» غير مصرح له بالفعل ${action}` };
    }

    if ((action === 'reject' || action === 'reopen') &&
        (!reason || reason.trim().length < MIN_REASON_LENGTH)) {
      return { allowed: false, reason: `سبب إلزامي (${MIN_REASON_LENGTH} أحرف على الأقل) للفعل ${action}` };
    }

    return { allowed: true };
  }

  // ── التنفيذ ──

  public async transition(
    ref: ResultsEntityRef,
    action: ResultsLifecycleAction,
    actor: ResultsLifecycleActor,
    opts: { reason?: string; signatures?: ResultsOfficialSignatures; publishMeta?: PublishMeta } = {},
  ): Promise<ResultsTransitionEvent> {
    const check = await this.canTransition(ref, action, actor, opts.reason);
    if (!check.allowed) {
      throw new Error(check.reason || 'انتقال غير مصرح به');
    }

    const adapter = this.adapters.get(ref.kind)!;
    const from = (await this.getStage(ref))!;
    const result = await adapter.apply(ref, action, actor, opts.reason, opts.signatures);
    if (!result && action !== 'publish') {
      throw new Error('فشل تطبيق الانتقال على المحرك الأصلي');
    }

    const to: ResultsLifecycleStage = action === 'publish'
      ? 'published'
      : await (async () => {
          const next = await this.getStage(ref);
          return next || from;
        })();

    const event: ResultsTransitionEvent = {
      id: `rlc_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`,
      ref,
      from,
      to,
      action,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      reason: opts.reason,
      pvNumber: result?.pvNumber,
      at: Date.now(),
    };

    this.transitionLog.unshift(event);
    this.persistLog();

    if (action === 'publish') {
      this.applyPublishSideEffects(ref, event, opts.publishMeta);
    }

    this.notify();
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('pfp:results-lifecycle-changed', { detail: event }));
      } catch { /* */ }
    }
    return event;
  }

  // ── أثر النشر: إحياء الأنابيب اليتيمة ──

  private applyPublishSideEffects(ref: ResultsEntityRef, event: ResultsTransitionEvent, meta?: PublishMeta): void {
    // 1) شريط النتائج المعتمدة (LiveResultsTicker كان يقرأ مفتاحاً لا يكتبه أحد)
    if (typeof localStorage !== 'undefined') {
      try {
        const item = {
          id: `${ref.kind}_${ref.id}_${event.at}`,
          competitionTitle: meta?.competitionTitle || ref.competitionId,
          discipline: meta?.discipline || '—',
          athlete: meta?.athlete || '—',
          club: meta?.club || '—',
          mark: meta?.mark || '—',
          wind: meta?.wind,
          isRecord: meta?.isRecord,
        };
        const stored = localStorage.getItem(TICKER_KEY);
        const list = stored ? JSON.parse(stored) : [];
        const next = [item, ...(Array.isArray(list) ? list : [])].slice(0, MAX_TICKER_ITEMS);
        localStorage.setItem(TICKER_KEY, JSON.stringify(next));
      } catch { /* */ }
    }

    // 2) البث السحابي — بث RESULTS_CERTIFIED الذي لم يكن له منتج إطلاقاً
    try {
      void realtimeBroadcastService.broadcastEvent({
        type: 'RESULTS_CERTIFIED',
        competitionId: ref.competitionId,
        senderDeviceId: typeof localStorage !== 'undefined'
          ? (localStorage.getItem('photo_finish_device_id') || 'lifecycle-service')
          : 'lifecycle-service',
        timestamp: event.at,
        payload: {
          entityRef: ref,
          action: 'publish',
          actor: { id: event.actorId, name: event.actorName, role: event.actorRole },
          pvNumber: event.pvNumber,
          meta,
        },
      });
    } catch { /* Supabase غير مهيأ — لا مشكلة، الأثر محلي محفوظ */ }
  }

  // ── السجل الموحد ──

  /**
   * تسجيل انتقال نُفّذ أصلاً داخل محرك قديم (بدون إعادة تطبيقه) — يوحّد أثر
   * التدقيق: المسارات القائمة (كـ smartJudgeWorkspaceService.certifyResults)
   * تكتب في السجل الموحد نفسه بصيغة واحدة بدل صيغ تدقيق متفرقة.
   */
  public recordExternalTransition(
    ref: ResultsEntityRef,
    action: ResultsLifecycleAction,
    from: ResultsLifecycleStage,
    to: ResultsLifecycleStage,
    actor: { id: string; name: string; role: string },
    reason?: string,
    pvNumber?: string,
  ): ResultsTransitionEvent {
    const event: ResultsTransitionEvent = {
      id: `rlc_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`,
      ref,
      from,
      to,
      action,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      reason,
      pvNumber,
      at: Date.now(),
    };
    this.transitionLog.unshift(event);
    this.persistLog();
    this.notify();
    return event;
  }

  public getHistory(ref?: ResultsEntityRef, limit = 50): ResultsTransitionEvent[] {
    this.loadLog();
    const list = ref
      ? this.transitionLog.filter(e => e.ref.kind === ref.kind && e.ref.id === ref.id)
      : this.transitionLog;
    return list.slice(0, limit);
  }

  private loadLog(): void {
    if (this.logLoaded) return;
    this.logLoaded = true;
    if (typeof localStorage === 'undefined') return;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) this.transitionLog = parsed;
      }
    } catch { this.transitionLog = []; }
  }

  private persistLog(): void {
    this.loadLog();
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.transitionLog.slice(0, MAX_LOG_ENTRIES)));
    } catch { /* */ }
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    this.listeners.forEach(fn => {
      try { fn(); } catch { /* */ }
    });
  }

  /** تصفير للاختبارات */
  public resetForTest(): void {
    this.transitionLog = [];
    this.logLoaded = false;
    if (typeof localStorage !== 'undefined') {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* */ }
    }
  }
}

export const resultsLifecycleService = new ResultsLifecycleService();
