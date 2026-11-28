/**
 * PHOTO FINISH PRO AI — Unified Results Lifecycle Types (Stage 5)
 * ================================================================
 * دورة حياة نتائج موحدة: آلة حالات واحدة قانونية لكل النتائج في المنصة
 * (ميدان، مضمار/ضاحية، مكتب المنافسات، الأوراق الرقمية) بدل ست آلات متوازية
 * متفرقة. كل حالة أصلية (native) تُصدَّر إلى مرحلة قانونية واحدة عبر جدول
 * التوحيد أدناه — المرجع الوحيد لعرض الحالة في كل الواجهات والتقارير.
 */

/** المراحل القانونية الموحدة لدورة حياة النتائج */
export type ResultsLifecycleStage =
  | 'draft'
  | 'in_progress'
  | 'awaiting_certification'
  | 'official_certified'
  | 'published'
  | 'rejected';

export const RESULTS_LIFECYCLE_STAGES: readonly ResultsLifecycleStage[] = [
  'draft', 'in_progress', 'awaiting_certification',
  'official_certified', 'published', 'rejected',
];

/** تسميات عربية رسمية للمراحل (توحيد العرض في كل الواجهات) */
export const RESULTS_LIFECYCLE_LABELS_AR: Record<ResultsLifecycleStage, string> = {
  draft: 'مسودة',
  in_progress: 'قيد التحكيم',
  awaiting_certification: 'بانتظار الاعتماد',
  official_certified: 'معتمد رسمياً',
  published: 'منشور رسمياً',
  rejected: 'مرفوض',
};

/** الأنواع المدعومة من كيانات النتائج */
export type ResultsEntityKind = 'field_event' | 'xc_results' | 'bureau_discipline' | 'digital_sheet';

export interface ResultsEntityRef {
  kind: ResultsEntityKind;
  id: string;
  competitionId: string;
}

/** الأفعال القانونية على دورة الحياة */
export type ResultsLifecycleAction =
  | 'start'
  | 'submit_for_review'
  | 'certify'
  | 'reject'
  | 'reopen'
  | 'publish';

export interface ResultsLifecycleActor {
  id: string;
  name: string;
  role: string;
  sessionToken?: string;
}

export interface ResultsTransitionEvent {
  id: string;
  ref: ResultsEntityRef;
  from: ResultsLifecycleStage;
  to: ResultsLifecycleStage;
  action: ResultsLifecycleAction;
  actorId: string;
  actorName: string;
  actorRole: string;
  reason?: string;
  pvNumber?: string;
  at: number;
}

/** التوقيعات الرسمية الثلاثة عند الاعتماد (الحكم العام / التوقيت / المضمار) */
export interface ResultsOfficialSignatures {
  chiefJudge?: string;
  timingJudge?: string;
  trackJudge?: string;
}

/**
 * جدول التوحيد: كل قيمة حالة أصلية موجودة في المنصة تُصدر إلى مرحلة قانونية.
 * (FieldEventCompetition.status، AthleticsCompetition.status،
 *  CompetitionResultStatus، OperationLifecycleStatus، SheetStatus،
 *  Supabase EventStatus/competitions.status …)
 */
const NATIVE_STATUS_TO_STAGE: Record<string, ResultsLifecycleStage> = {
  // مسودة / مجدولة
  draft: 'draft',
  scheduled: 'draft',
  upcoming: 'draft',
  recorded: 'draft',
  sent: 'draft',
  // قيد العمل
  in_progress: 'in_progress',
  ready: 'in_progress',
  live: 'in_progress',
  running: 'in_progress',
  received: 'in_progress',
  provisional: 'in_progress',
  // بانتظار الاعتماد
  completed: 'awaiting_certification',
  submitted: 'awaiting_certification',
  under_review: 'awaiting_certification',
  pending: 'awaiting_certification',
  awaiting_certification: 'awaiting_certification',
  // معتمد رسمياً
  official: 'official_certified',
  certified: 'official_certified',
  approved: 'official_certified',
  closed: 'official_certified',
  locked: 'official_certified',
  official_locked: 'official_certified',
  sanctioned: 'official_certified',
  // منشور
  published: 'published',
  // مرفوض
  rejected: 'rejected',
};

/**
 * تحويل أي حالة أصلية إلى المرحلة القانونية الموحدة.
 * القيم المجهولة تُعامل كـ in_progress (الوضع الآمن الميداني).
 */
export function mapNativeResultsStatus(native: string | null | undefined): ResultsLifecycleStage {
  if (!native) return 'in_progress';
  return NATIVE_STATUS_TO_STAGE[String(native)] || 'in_progress';
}

/** هل الانتقال بين المرحلتين قانوني حسب آلة الحالات الموحدة؟ */
export function isLegalStageTransition(from: ResultsLifecycleStage, action: ResultsLifecycleAction): boolean {
  switch (action) {
    case 'start':
      return from === 'draft';
    case 'submit_for_review':
      return from === 'draft' || from === 'in_progress';
    case 'certify':
      return from === 'awaiting_certification';
    case 'reject':
      return from === 'awaiting_certification';
    case 'reopen':
      return from === 'official_certified' || from === 'published' || from === 'rejected';
    case 'publish':
      return from === 'official_certified';
    default:
      return false;
  }
}

/** الأدوار المصرح لها بكل فعل (مرآة authService.canCertifyResults وصلاحيات البوابة) */
export const ACTION_ALLOWED_ROLES: Record<ResultsLifecycleAction, readonly string[]> = {
  start: ['chief_judge', 'judge', 'league', 'admin', 'field_judge', 'starter', 'timekeeper'],
  submit_for_review: ['chief_judge', 'judge', 'league', 'admin', 'field_judge'],
  certify: ['chief_judge', 'league', 'admin'],
  reject: ['league', 'admin'],
  reopen: ['chief_judge', 'league', 'admin'],
  publish: ['league', 'admin'],
};

/** الحد الأدنى لطول سبب الرفض/إعادة الفتح (مرآة القواعد المعمول بها) */
export const MIN_REASON_LENGTH = 5;
