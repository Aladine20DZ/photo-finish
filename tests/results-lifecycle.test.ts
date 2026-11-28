/**
 * المرحلة 5 — دورة حياة النتائج الموحدة (Unified Results Lifecycle)
 * =================================================================
 * 1. جدول التوحيد يغطي كل القيم الأصلية المنتشرة في المنصة الست.
 * 2. محوّل الميدان: submit_for_review → certify عبر fieldEventService الفعلي.
 * 3. محوّل الضاحية/المضمار: عبر chiefJudgeControlService مع سبب إلزامي لإعادة الفتح.
 * 4. النشر publish يكتب شريط النتائج المعتمدة (المفتاح اليتيم) ويُسجَّل في السجل الموحد.
 * 5. الحارس: أدوار غير مصرحة تُرفض، الأسباب القصيرة تُرفض، الانتقالات غير القانونية تُرفض.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  mapNativeResultsStatus,
  isLegalStageTransition,
  RESULTS_LIFECYCLE_STAGES,
} from '../src/types/resultsLifecycle';
import {
  resultsLifecycleService,
} from '../src/services/resultsLifecycleService';
import { fieldEventService } from '../src/services/fieldEventService';
import { chiefJudgeControlService } from '../src/services/chiefJudgeControlService';

// ═══ بيئة localStorage دنيا للعقدة ═══
const memStore = new Map<string, string>();
const localStorageStub = {
  getItem: (k: string) => (memStore.has(k) ? (memStore.get(k) as string) : null),
  setItem: (k: string, v: string) => { memStore.set(k, String(v)); },
  removeItem: (k: string) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
  key: (i: number) => Array.from(memStore.keys())[i] ?? null,
  get length() { return memStore.size; },
};
let savedLocalStorage: any;

// تركيب البيئة على مستوى الملف — خدمة دورة الحياة تكتب السجل وشريط النتائج في كل البلوكات
savedLocalStorage = (globalThis as any).localStorage;
(globalThis as any).localStorage = localStorageStub;

const CHIEF = { id: 'chief_lc_1', name: 'الحكم العام الموحد', role: 'chief_judge' };
const LEAGUE = { id: 'league_lc_1', name: 'مدير الرابطة', role: 'league' };
const JUDGE = { id: 'judge_lc_1', name: 'حكم ميدان', role: 'judge' };

describe('المرحلة 5 — جدول توحيد الحالات الأصلية (mapNativeResultsStatus)', () => {
  it('يغطي كل القيم الأصلية من آلات الحالات الست', () => {
    // FieldEventCompetition / AthleticsCompetition
    expect(mapNativeResultsStatus('scheduled')).toBe('draft');
    expect(mapNativeResultsStatus('in_progress')).toBe('in_progress');
    expect(mapNativeResultsStatus('completed')).toBe('awaiting_certification');
    expect(mapNativeResultsStatus('official')).toBe('official_certified');
    // CompetitionResultStatus (الضاحية)
    expect(mapNativeResultsStatus('provisional')).toBe('in_progress');
    expect(mapNativeResultsStatus('under_review')).toBe('awaiting_certification');
    expect(mapNativeResultsStatus('certified')).toBe('official_certified');
    // OperationLifecycleStatus (مكتب المنافسات)
    expect(mapNativeResultsStatus('recorded')).toBe('draft');
    expect(mapNativeResultsStatus('sent')).toBe('draft');
    expect(mapNativeResultsStatus('received')).toBe('in_progress');
    expect(mapNativeResultsStatus('locked')).toBe('official_certified');
    expect(mapNativeResultsStatus('rejected')).toBe('rejected');
    // SheetStatus (الأوراق الرقمية)
    expect(mapNativeResultsStatus('draft')).toBe('draft');
    expect(mapNativeResultsStatus('submitted')).toBe('awaiting_certification');
    expect(mapNativeResultsStatus('approved')).toBe('official_certified');
    expect(mapNativeResultsStatus('closed')).toBe('official_certified');
    // Supabase EventStatus / competitions
    expect(mapNativeResultsStatus('official_locked')).toBe('official_certified');
    expect(mapNativeResultsStatus('published')).toBe('published');
    expect(mapNativeResultsStatus('sanctioned')).toBe('official_certified');
    expect(mapNativeResultsStatus('live')).toBe('in_progress');
    expect(mapNativeResultsStatus('upcoming')).toBe('draft');
  });

  it('القيم المجهولة تُعامل بأمان كـ in_progress', () => {
    expect(mapNativeResultsStatus('something_new')).toBe('in_progress');
    expect(mapNativeResultsStatus(null)).toBe('in_progress');
    expect(mapNativeResultsStatus(undefined)).toBe('in_progress');
  });

  it('كل مراحل آلة الحالات القانونية معرفة بالتسميات', () => {
    expect(RESULTS_LIFECYCLE_STAGES).toHaveLength(6);
    for (const stage of RESULTS_LIFECYCLE_STAGES) {
      expect(typeof stage).toBe('string');
    }
  });

  it('الانتقالات القانونية فقط تُقبل في آلة الحالات', () => {
    expect(isLegalStageTransition('draft', 'start')).toBe(true);
    expect(isLegalStageTransition('in_progress', 'submit_for_review')).toBe(true);
    expect(isLegalStageTransition('awaiting_certification', 'certify')).toBe(true);
    expect(isLegalStageTransition('awaiting_certification', 'reject')).toBe(true);
    expect(isLegalStageTransition('official_certified', 'publish')).toBe(true);
    expect(isLegalStageTransition('official_certified', 'reopen')).toBe(true);
    // غير قانونية
    expect(isLegalStageTransition('draft', 'certify')).toBe(false);
    expect(isLegalStageTransition('in_progress', 'publish')).toBe(false);
    expect(isLegalStageTransition('published', 'publish')).toBe(false);
    expect(isLegalStageTransition('in_progress', 'reject')).toBe(false);
  });
});

describe('المرحلة 5 — محوّل أحداث الميدان (field_event)', () => {
  let eventCompId: string;

  beforeEach(async () => {
    resultsLifecycleService.resetForTest();
    const comp = await fieldEventService.getOrCreateEvent({
      competitionId: `comp_lc_field_${Date.now()}`,
      disciplineId: 'disc_long_jump_lc',
      name: 'الوثب الطويل — دورة الحياة الموحدة',
      disciplineType: 'long_jump',
      gender: 'M',
      category: 'SENIOR',
    });
    eventCompId = comp.id;
  });

  it('المسار الكامل: قيد التحكيم → بانتظار الاعتماد → معتمد رسمياً مع سجل موحد', async () => {
    const ref = { kind: 'field_event' as const, id: eventCompId, competitionId: 'comp_lc_field' };
    await expect(resultsLifecycleService.getStage(ref)).resolves.toBe('in_progress');

    const submitEv = await resultsLifecycleService.transition(ref, 'submit_for_review', JUDGE);
    expect(submitEv.from).toBe('in_progress');
    expect(submitEv.to).toBe('awaiting_certification');

    await expect(resultsLifecycleService.getStage(ref)).resolves.toBe('awaiting_certification');

    const certifyEv = await resultsLifecycleService.transition(ref, 'certify', CHIEF);
    expect(certifyEv.to).toBe('official_certified');

    // الحالة الأصلية في fieldEventService تغيرت فعلاً
    const native = await fieldEventService.getCompetitionById(eventCompId);
    expect(native?.status).toBe('official');

    // السجل الموحد يحوي كل الانتقالات بالترتيب
    const history = resultsLifecycleService.getHistory(ref);
    expect(history.map(h => h.action)).toEqual(['certify', 'submit_for_review']);
    expect(history[0].actorRole).toBe('chief_judge');
  });

  it('الاعتماد المباشر من قيد التحكيم مرفوض (يجب المرور بانتظار الاعتماد)', async () => {
    const ref = { kind: 'field_event' as const, id: eventCompId, competitionId: 'comp_lc_field' };
    await expect(resultsLifecycleService.transition(ref, 'certify', CHIEF))
      .rejects.toThrow(/غير قانوني/);
  });

  it('حكم ميدان عادي لا يملك صلاحية الاعتماد', async () => {
    const ref = { kind: 'field_event' as const, id: eventCompId, competitionId: 'comp_lc_field' };
    await resultsLifecycleService.transition(ref, 'submit_for_review', JUDGE);
    await expect(resultsLifecycleService.transition(ref, 'certify', JUDGE))
      .rejects.toThrow(/غير مصرح/);
  });

  it('إعادة الفتح بعد الاعتماد تعيد الحدث إلى قيد التحكيم (بسبب إلزامي)', async () => {
    const ref = { kind: 'field_event' as const, id: eventCompId, competitionId: 'comp_lc_field' };
    await resultsLifecycleService.transition(ref, 'submit_for_review', JUDGE);
    await resultsLifecycleService.transition(ref, 'certify', CHIEF);

    await expect(resultsLifecycleService.transition(ref, 'reopen', LEAGUE, { reason: 'ا' }))
      .rejects.toThrow(/إلزامي/);

    const reopenEv = await resultsLifecycleService.transition(ref, 'reopen', LEAGUE, { reason: 'طعن من نادي الوحدة على نتيجة الوثب' });
    expect(reopenEv.to).toBe('in_progress');
    const native = await fieldEventService.getCompetitionById(eventCompId);
    expect(native?.status).toBe('in_progress');
  });
});

describe('المرحلة 5 — محوّل نتائج الضاحية/المضمار (xc_results)', () => {
  const compId = `comp_xc_lc_${Date.now()}`;

  beforeEach(() => {
    resultsLifecycleService.resetForTest();
    chiefJudgeControlService.setCompetitionResultStatus(compId, 'provisional');
  });

  it('من provisional إلى certified عبر آلة الحالات الموحدة', async () => {
    const ref = { kind: 'xc_results' as const, id: compId, competitionId: compId };
    await expect(resultsLifecycleService.getStage(ref)).resolves.toBe('in_progress');

    await resultsLifecycleService.transition(ref, 'submit_for_review', CHIEF);
    await expect(resultsLifecycleService.getStage(ref)).resolves.toBe('awaiting_certification');
    expect(chiefJudgeControlService.getCompetitionResultStatus(compId)).toBe('under_review');

    await resultsLifecycleService.transition(ref, 'certify', CHIEF);
    await expect(resultsLifecycleService.getStage(ref)).resolves.toBe('official_certified');
    expect(chiefJudgeControlService.getCompetitionResultStatus(compId)).toBe('certified');
  });

  it('إعادة الفتح تمر عبر unlockResults الحقيقي وتُدقق السبب', async () => {
    const ref = { kind: 'xc_results' as const, id: compId, competitionId: compId };
    await resultsLifecycleService.transition(ref, 'submit_for_review', CHIEF);
    await resultsLifecycleService.transition(ref, 'certify', CHIEF);

    await expect(resultsLifecycleService.transition(ref, 'reopen', CHIEF, { reason: 'قصير' }))
      .rejects.toThrow(/إلزامي/);

    await resultsLifecycleService.transition(ref, 'reopen', CHIEF, { reason: 'طعن مقبول على ترتيب المراكز الثلاثة الأولى' });
    expect(chiefJudgeControlService.getCompetitionResultStatus(compId)).toBe('under_review');
    await expect(resultsLifecycleService.getStage(ref)).resolves.toBe('awaiting_certification');
  });
});

describe('المرحلة 5 — النشر الرسمي publish وإحياء الأنابيب اليتيمة', () => {
  let eventCompId: string;

  beforeEach(async () => {
    resultsLifecycleService.resetForTest();
    memStore.delete('pfp_certified_ticker_results');
    const comp = await fieldEventService.getOrCreateEvent({
      competitionId: `comp_lc_pub_${Date.now()}`,
      disciplineId: 'disc_shot_put_lc',
      name: 'دفع الجلة — نشر رسمي',
      disciplineType: 'shot_put',
      gender: 'M',
      category: 'SENIOR',
    });
    eventCompId = comp.id;
  });

  it('publish من غير official_certified مرفوض، وبعد الاعتماد يكتب شريط النتائج', async () => {
    const ref = { kind: 'field_event' as const, id: eventCompId, competitionId: 'comp_lc_pub' };
    await resultsLifecycleService.transition(ref, 'submit_for_review', JUDGE);

    // النشر قبل الاعتماد مرفوض
    await expect(resultsLifecycleService.transition(ref, 'publish', LEAGUE))
      .rejects.toThrow(/غير قانوني/);

    await resultsLifecycleService.transition(ref, 'certify', CHIEF);

    // النشر من طرف حكم مرفوض (دور الرابطة/الإدارة فقط)
    await expect(resultsLifecycleService.transition(ref, 'publish', CHIEF))
      .rejects.toThrow(/غير مصرح/);

    const pubEv = await resultsLifecycleService.transition(ref, 'publish', LEAGUE, {
      publishMeta: {
        competitionTitle: 'البطولة الولائية — دورة الحياة',
        discipline: 'دفع الجلة — نشر رسمي',
        athlete: 'حمزة عثماني',
        club: 'مولودية سعيدة',
        mark: '17.10م',
      },
    });
    expect(pubEv.to).toBe('published');

    // المفتاح اليتيم صار يُكتب فعلاً — شريط النتائج المعتمدة يعرضها
    const ticker = JSON.parse(memStore.get('pfp_certified_ticker_results') || '[]');
    expect(Array.isArray(ticker)).toBe(true);
    expect(ticker.length).toBeGreaterThanOrEqual(1);
    expect(ticker[0].discipline).toBe('دفع الجلة — نشر رسمي');
    expect(ticker[0].id).toContain(eventCompId);

    // السجل الموحد يوثق النشر
    const history = resultsLifecycleService.getHistory(ref);
    expect(history[0].action).toBe('publish');
    expect(history[0].actorRole).toBe('league');
  });

  it('publish للضاحية يعمل بعد الاعتماد ويُسجَّل في السجل الموحد', async () => {
    const compId = `comp_xc_pub_${Date.now()}`;
    chiefJudgeControlService.setCompetitionResultStatus(compId, 'provisional');
    const ref = { kind: 'xc_results' as const, id: compId, competitionId: compId };
    await resultsLifecycleService.transition(ref, 'submit_for_review', CHIEF);
    await resultsLifecycleService.transition(ref, 'certify', CHIEF);
    const pubEv = await resultsLifecycleService.transition(ref, 'publish', LEAGUE);
    expect(pubEv.to).toBe('published');
    expect(resultsLifecycleService.getHistory(ref)[0].action).toBe('publish');
  });
});

describe('المرحلة 5 — السجل الموحد (تخزين بصيغة واحدة)', () => {
  beforeEach(() => {
    resultsLifecycleService.resetForTest();
  });

  it('recordExternalTransition يوحّد أثر المسارات القائمة في السجل نفسه', () => {
    const ref = { kind: 'field_event' as const, id: 'evt_external_1', competitionId: 'comp_ext' };
    const ev = resultsLifecycleService.recordExternalTransition(
      ref,
      'certify',
      'awaiting_certification',
      'official_certified',
      { id: 'chief_ext', name: 'حكم خارجي', role: 'chief_judge' },
    );
    expect(ev.action).toBe('certify');
    expect(resultsLifecycleService.getHistory(ref)).toHaveLength(1);
    expect(resultsLifecycleService.getHistory()[0].actorRole).toBe('chief_judge');

    // صيغة السجل المخزّن واحدة عبر كل المسارات
    const stored = JSON.parse(memStore.get('pfp_results_lifecycle_v1') || '[]');
    expect(stored[0].ref.kind).toBe('field_event');
    expect(stored[0].to).toBe('official_certified');
  });

  it('السجل يُخزَّن في pfp_results_lifecycle_v1 ويُسترجع عند إعادة التحميل', async () => {
    const compId = `comp_persist_${Date.now()}`;
    chiefJudgeControlService.setCompetitionResultStatus(compId, 'provisional');
    const ref = { kind: 'xc_results' as const, id: compId, competitionId: compId };
    await resultsLifecycleService.transition(ref, 'submit_for_review', CHIEF);
    await resultsLifecycleService.transition(ref, 'certify', CHIEF);

    const stored = JSON.parse(memStore.get('pfp_results_lifecycle_v1') || '[]');
    expect(stored.length).toBe(2);
    expect(stored[0].action).toBe('certify');

    // محاكاة إعادة تحميل الصفحة: تصفير ذاكرة الخدمة فقط ثم القراءة من التخزين
    (resultsLifecycleService as any).transitionLog = [];
    (resultsLifecycleService as any).logLoaded = false;
    const history = resultsLifecycleService.getHistory(ref);
    expect(history.length).toBe(2);
    expect(history[0].to).toBe('official_certified');
  });
});

describe('المرحلة 5 — البيئة (تثبيت localStorage stub)', () => {
  it('البيئة مثبتة — localStorage stub يعمل على مستوى الملف كله', () => {
    localStorageStub.setItem('probe', '1');
    expect(localStorageStub.getItem('probe')).toBe('1');
    localStorageStub.removeItem('probe');
    expect(localStorageStub.getItem('probe')).toBeNull();
  });
});
