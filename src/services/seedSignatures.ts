/**
 * سجل تواقيع البذور — Seed Signatures (v2.0.0 قبل إزالة البذور التشغيلية)
 * ═══════════════════════════════════════════════════════════════════════════
 * سجل مجمّد (frozen) لكل هوية بذور معروفة من الشيفرة القديمة السابقة لإزالة
 * البذور (المرحلة 3 — معمار البيانات). القيم مستخرجة حرفياً من git HEAD
 * (60697e4) — من ثوابت البذور قبل حذفها من شجرة العمل:
 *
 *   competitionsService        → DEFAULT_NATIONAL_COMPETITIONS (comp_lwas_01, comp_nat_01..05)
 *                                 + الخريطة الافتراضية القديمة activeCompByLeague (comp_faa_01)
 *   judgesAssignmentService    → DEFAULT_JUDGES (jdg_01..07) + DEFAULT_JUDGE_ASSIGNMENTS (asg_01..06)
 *                                 + بادئات رموز المهام المولّدة (DUTY-ALG-)
 *   competitionEntriesService  → DEFAULT_ENTRIES (ent_lwas_01..07, ent_01..12)
 *   eventsService              → DEFAULT_EVENTS (evt_lwas_2026_summer, evt_lwas_2026_cross)
 *   coachWorkflowService       → DEFAULT_COACHES + DEFAULT_REGISTRATIONS
 *   fieldEventService          → DEFAULT_FIELD_COMPETITIONS (field_lj/sp/hj_final_2026)
 *   App.tsx                    → مسابقة الضاحية الافتراضية (comp_cc_default) + DEFAULT_RUNNERS
 *   athleteStore               → بادئة العدائين الافتراضية (عداء الرواق)
 *   lwasService                → DEFAULT_LWAS_NEWS (news_lwas_01..04) + سجل الأرقام (rec_lwas_01..08)
 *   LeagueExecutiveSuite       → أندية الولاية الافتراضية (OSA, MCS, WAH, WYR)
 *   competitionsBureauService  → تخصصات مكتب التحكيم الافتراضية (disc_100m_final ...)
 *   DutyCodeCheckIn            → رموز المهام السحرية الخمسة (LIG31-7K4M-Q9TX ...)
 *   chiefJudge/panel seeds     → بادئات رموز حكام سعيدة (CHIEF-SAIDA- ...)
 *
 * هذه التواقيع تُستخدم فقط لمهاجر التنظيف لمسح البذور من التثبيتات القديمة — لا تستوردوها في شاشات التشغيل.
 */

/** مجموعة نصية مجمّدة — لا تعديل عليها إطلاقاً */
function freezeList(ids: readonly string[]): readonly string[] {
  return Object.freeze([...ids]);
}

/** هويات منافسات المضمار والميدان والضاحية الوطنية المزروعة سابقاً (competitionsService HEAD) */
export const SEED_COMPETITION_IDS: readonly string[] = freezeList([
  'comp_lwas_01',
  'comp_nat_01',
  'comp_nat_02',
  'comp_nat_03',
  'comp_nat_04',
  'comp_nat_05',
  // مرجع قديم متبقٍ في خريطة activeCompByLeague الافتراضية (lg_faa) في HEAD — لا وجود له ككيان لكنه
  // قد يكون مُ Persisted كقيمة مرجعية على التثبيتات القديمة
  'comp_faa_01',
]);

/** الحكام المعتمدون المزروعون (judgesAssignmentService DEFAULT_JUDGES) */
export const SEED_JUDGE_IDS: readonly string[] = freezeList([
  'jdg_01',
  'jdg_02',
  'jdg_03',
  'jdg_04',
  'jdg_05',
  'jdg_06',
  'jdg_07',
]);

/** مهام الحكام المزروعة (judgesAssignmentService DEFAULT_JUDGE_ASSIGNMENTS) */
export const SEED_ASSIGNMENT_IDS: readonly string[] = freezeList([
  'asg_01',
  'asg_02',
  'asg_03',
  'asg_04',
  'asg_05',
  'asg_06',
]);

/** قوائم المشاركين المزروعة (competitionEntriesService DEFAULT_ENTRIES) */
export const SEED_ENTRY_IDS: readonly string[] = freezeList([
  // بطولة سعيدة الولائية
  'ent_lwas_01',
  'ent_lwas_02',
  'ent_lwas_03',
  'ent_lwas_04',
  'ent_lwas_05',
  'ent_lwas_06',
  'ent_lwas_07',
  // البطولة الوطنية للأكابر
  'ent_01',
  'ent_02',
  'ent_03',
  'ent_04',
  'ent_05',
  'ent_06',
  'ent_07',
  'ent_08',
  'ent_09',
  'ent_10',
  'ent_11',
  'ent_12',
]);

/** الفعاليات الافتراضية (eventsService DEFAULT_EVENTS) */
export const SEED_EVENT_IDS: readonly string[] = freezeList([
  'evt_lwas_2026_summer',
  'evt_lwas_2026_cross',
]);

/** المدربون المزروعون (coachWorkflowService DEFAULT_COACHES) */
export const SEED_COACH_IDS: readonly string[] = freezeList([
  'coach_mca_01',
  'coach_gsp_01',
  'coach_crb_01',
]);

/** تسجيلات المدربين المزروعة (coachWorkflowService DEFAULT_REGISTRATIONS) */
export const SEED_REGISTRATION_IDS: readonly string[] = freezeList([
  'reg_01_mca',
  'reg_02_gsp',
]);

/** مسابقات الميدان الافتراضية في IndexedDB (fieldEventService DEFAULT_FIELD_COMPETITIONS) */
export const SEED_FIELD_COMPETITION_IDS: readonly string[] = freezeList([
  'field_lj_final_2026',
  'field_sp_final_2026',
  'field_hj_final_2026',
]);

/** مسابقات الضاحية الافتراضية في IndexedDB store 'competitions' (App.tsx HEAD) */
export const SEED_XC_COMPETITION_IDS: readonly string[] = freezeList([
  'comp_cc_default',
]);

/** رموز أندية سعيدة الافتراضية (LeagueExecutiveSuite — بذور حالة الأندية) */
export const SEED_CLUB_CODES: readonly string[] = freezeList([
  'OSA',
  'MCS',
  'WAH',
  'WYR',
]);

/** أسماء العدائين الافتراضيين (App.tsx DEFAULT_RUNNERS) */
export const SEED_RUNNER_NAMES: readonly string[] = freezeList([
  'يوسف العبدلي',
  'سفيان البقالي',
  'توفيق مخلوفي',
  'معتز برشم',
]);

/** أرقام صدريات العدائين الافتراضيين (App.tsx DEFAULT_RUNNERS — 101..104) */
export const SEED_RUNNER_BIBS: readonly number[] = Object.freeze([101, 102, 103, 104]);

/** أزواج الاسم+الصدريات المعروفة — للمطابقة الجراحية الزوجية في photo_finish_runners */
export interface SeedRunnerIdentity {
  readonly name: string;
  readonly bib: number;
}

export const SEED_RUNNER_IDENTITIES: readonly SeedRunnerIdentity[] = Object.freeze([
  { name: 'يوسف العبدلي', bib: 101 },
  { name: 'سفيان البقالي', bib: 102 },
  { name: 'توفيق مخلوفي', bib: 103 },
  { name: 'معتز برشم', bib: 104 },
] as const);

/** بادئة العدائين الافتراضيين المولّدين آلياً (athleteStore + App.tsx: `عداء الرواق N`) */
export const SEED_ATHLETE_PLACEHOLDER_PREFIX: string = 'عداء الرواق';

/** أخبار الرابطة الرسمية المزروعة (lwasService DEFAULT_LWAS_NEWS) */
export const SEED_NEWS_IDS: readonly string[] = freezeList([
  'news_lwas_01',
  'news_lwas_02',
  'news_lwas_03',
  'news_lwas_04',
]);

/** عناوين الأخبار المزروعة حرفياً — للمطابقة في غياب معرّف مستقر (lwasService HEAD) */
export const SEED_NEWS_TITLES: readonly string[] = freezeList([
  'افتتاح التسجيلات الرسمية للبطولة الولائية الصيفية لألعاب القوى 2026',
  'ملتقى تكويني لحكام الرابطة حول تقنيات Photo Finish والتوقيت الآلي FAT',
  'اعتماد 3 أرقام قياسية ولائية جديدة لعدائي أندية سعيدة في المسافات نصف الطويلة',
  'البطولة الولائية للعدو الريفي بغابة العشية 2026 — البرنامج النهائي وتوقيت الانطلاق',
]);

/** أرقام الأداء القياسية الولائية المزروعة (lwasService HEAD — تُخزّن ضمن سجل الخدمة) */
export const SEED_RECORD_IDS: readonly string[] = freezeList([
  'rec_lwas_01',
  'rec_lwas_02',
  'rec_lwas_03',
  'rec_lwas_04',
  'rec_lwas_05',
  'rec_lwas_06',
  'rec_lwas_07',
  'rec_lwas_08',
]);

/** بادئات رموز المهام المولّدة آلياً في الشيفرة القديمة (judgesAssignmentService + بذور حكام سعيدة) */
export const SEED_DUTY_CODE_PREFIXES: readonly string[] = freezeList([
  'DUTY-ALG-',
  'CHIEF-SAIDA-',
  'FINISH-SAIDA-',
  'START-SAIDA-',
  'FIELD-SAIDA-',
  'CALL-SAIDA-',
]);

/** رموز المهام السحرية الخمسة من DutyCodeCheckIn (PRESET_DEMO_TASKS) */
export const SEED_MAGIC_CODES: readonly string[] = freezeList([
  'LIG31-7K4M-Q9TX',
  'LIG16-CHF2-M4RK',
  'LIG25-CALL-RO0M',
  'LIG19-STRT-GUN1',
  'LIG02-CHKP-CP02',
]);

/** تخصصات مكتب التحكيم الافتراضية (competitionsBureauService HEAD) */
export const SEED_BUREAU_DISCIPLINE_IDS: readonly string[] = freezeList([
  'disc_100m_final',
  'disc_400m_hurdles',
  'disc_long_jump_final',
  'disc_shot_put_final',
  'disc_relay_4x100m',
]);

/** بادئة معرّفات تخصصات مكتب التحكيم المولّدة (disc_default وأشباهها) */
export const SEED_BUREAU_DISCIPLINE_PREFIX: string = 'disc_';

/**
 * المجموع الإجمالي لكل معرّفات البذور المعروفة (بلا تكرار) — يُستخدم لمسح سلة المحذوفات
 * (pfp_league_recycle_bin_*) وأي تسجيل يحمل payload.id تابعاً لأحد أطقم البذور.
 * ملاحظة: رموز الأندية (OSA...) قصيرة جداً وقد تعطي تطابقات خاطئة — تُستثنى من هنا
 * وتُطابق صراحةً فقط في سياق payloads الأندية.
 */
export const SEED_ALL_IDS: readonly string[] = freezeList(
  Array.from(
    new Set<string>([
      ...SEED_COMPETITION_IDS,
      ...SEED_JUDGE_IDS,
      ...SEED_ASSIGNMENT_IDS,
      ...SEED_ENTRY_IDS,
      ...SEED_EVENT_IDS,
      ...SEED_COACH_IDS,
      ...SEED_REGISTRATION_IDS,
      ...SEED_FIELD_COMPETITION_IDS,
      ...SEED_XC_COMPETITION_IDS,
      ...SEED_NEWS_IDS,
      ...SEED_RECORD_IDS,
      ...SEED_BUREAU_DISCIPLINE_IDS,
      ...SEED_MAGIC_CODES,
    ])
  )
);

/** هل القيمة معرّف بذرة معروف؟ (مطابقة تامة — لا بادئات) */
export function isKnownSeedId(value: unknown): boolean {
  return typeof value === 'string' && SEED_ALL_IDS.includes(value);
}

/**
 * هل الرمز رمز مهمة من بذور الشيفرة القديمة؟
 * إما مطابقة تامة لأحد الرموز السحرية الخمسة، أو بادئة من البادئات المولّدة آلياً.
 */
export function isSeedDutyCode(code: unknown): boolean {
  if (typeof code !== 'string' || code.length === 0) return false;
  if (SEED_MAGIC_CODES.includes(code)) return true;
  const upper = code.toUpperCase();
  return SEED_DUTY_CODE_PREFIXES.some((prefix) => upper.startsWith(prefix.toUpperCase()));
}
