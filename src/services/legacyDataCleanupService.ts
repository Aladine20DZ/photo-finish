/**
 * مهاجر تنظيف التثبيتات القديمة — Legacy Data Cleanup Migration (one-time)
 * ═══════════════════════════════════════════════════════════════════════════
 * هدفه الوحيد: مسح بذور v2.0.0 المزروعة سابقاً على الأجهزة القديمة (localStorage
 * + IndexedDB) حتى تتقارب كل التثبيتات إلى حالة نظيفة بلا بذور تشغيلية.
 *
 * المبدأ الجراحي الحاكم (SAFETY PRINCIPLE):
 *   نحذف حصراً السجلات المطابقة لتواقيع البذور في seedSignatures — أي سجل لا
 *   يطابق تُرك دون مساس (بيانات المستخدم الحقيقية محمية). المفاتيح التالفة
 *   (JSON غير صالح) تُترك بايت-مطابقة وتُبلّغ في errors[]. المفاتيح المحمية
 *   (الهوية/الثيم/الترخيص/الجلسات/الرابطات المسجلة/اللغة/الإشعارات) لا تُلمس إطلاقاً.
 *
 * القواعد التشغيلية:
 *   - علامة one-time في pfp_v2_cleanup_v1 (JSON: {appliedAt, version, summary}) —
 *     إن وُجدت بإصدار >= الحالي فالتنفيذ no-op (skipped: 'already-applied').
 *   - كل خطوة معزولة بـ try/catch خاص — فشل خطوة لا يمنع البقية ولا يُسقط الإقلاع.
 *   - بيئات بلا localStorage/IndexedDB (node/اختبارات): no-op هادئ بلا استثناءات.
 *   - IndexedDB حصراً عبر idbCompat (openSharedDatabase) — لا فتح يدوي بإصدار خاص.
 *   - الوعد الجاري (in-flight) يُخزَّن مؤقتاً لتفادي ازدواج العمل.
 *   - runIfPending لا يرمي إطلاقاً — main.tsx يعتمد عليه قبل التحميل الديناميكي لـ App.
 */

import {
  SEED_COMPETITION_IDS,
  SEED_JUDGE_IDS,
  SEED_ASSIGNMENT_IDS,
  SEED_ENTRY_IDS,
  SEED_EVENT_IDS,
  SEED_COACH_IDS,
  SEED_REGISTRATION_IDS,
  SEED_FIELD_COMPETITION_IDS,
  SEED_XC_COMPETITION_IDS,
  SEED_CLUB_CODES,
  SEED_RUNNER_IDENTITIES,
  SEED_ATHLETE_PLACEHOLDER_PREFIX,
  SEED_NEWS_IDS,
  SEED_NEWS_TITLES,
  isKnownSeedId,
  isSeedDutyCode,
} from './seedSignatures';
import { openSharedDatabase, SHARED_DB_NAME, isConnectionDead } from './idbCompat';

// ─── الثوابت ─────────────────────────────────────────────────────────────────

/** مفتاح علامة التنظيف الواحد — JSON {appliedAt, version, summary} */
const CLEANUP_MARKER_KEY = 'pfp_v2_cleanup_v1';

/** إصدار المهاجر — ارفعه عند أي توسعة مستقبلية لمجموعات المسح */
const CLEANUP_VERSION = 1;

/** مفاتيح ميتة من شيفرة قديمة أُهجرت صيغها — تُحذف outright إن وُجدت */
const LEGACY_DEAD_KEYS: readonly string[] = Object.freeze([
  'pfp_judges_assignments_v1', // عُوّضت بـ pfp_judge_assignments_v2
  'pf_subscription_settings_v1', // عُوّضت بـ v3 في licenseManager
  'pfp_judge_offline_queue_v1', // رحّلها smartJudgeWorkspaceService بالفعل — يُحذف إن بقي
]);

/** مفاتيح scan-بالبادئة: عمليات مكتب التحكيم (سجّل + meta لكل منافسة) */
const BUREAU_OPS_PREFIX = 'pfp_competitions_bureau_ops_v1';

/** بادئات ملفات/تخطيط المنافسة — اللاحقة بعد البادئة هي معرّف المنافسة */
const PLANNING_PREFIX = 'pfp_competition_planning_v2_';
const COMP_FILE_V2_PREFIX = 'pfp_competition_file_v2_';
const COMP_FILE_LEGACY_PREFIX = 'pfp_competition_file_'; // يغطي v2_ أيضاً — يُفحص بالترتيب
const COMP_FILE_SHORT_PREFIX = 'pfp_comp_file_';

/** بادئة سلة المحذوفات لكل رابطة: pfp_league_recycle_bin_<leagueId> */
const RECYCLE_BIN_PREFIX = 'pfp_league_recycle_bin_';

/**
 * المفاتيح المحمية — لا تُلمس إطلاقاً (دفاع عميق أمام أي مسح بالبادئة):
 * هوية الرابطة وإعداداتها، الثيم والإعدادات العامة، مفاتيح الترخيص، جلسات
 * الرابطات، الرابطات المسجلة (خادمياً/مستخدماً — ليست بذوراً)، اللغة، الإشعارات.
 */
const PROTECTED_KEY_PREFIXES: readonly string[] = Object.freeze([
  'pfp_league_identity', // الهوية + مفاتيح الإعداد التابعة
  'pfp_league_session', // جلسات الرابطات v2 وما بعدها
  'pfp_registered_leagues', // الرابطات المسجلة من المستخدم/الخادم
  'pfp_preferred_language',
  'pfp_notifications',
  'pf_device_id',
  'pf_active_license',
  'pf_revocation_ledger',
  'pf_admin_portal_master_ledger',
  'pf_admin_license_ledger',
  'photo_finish_settings',
  'photo_finish_theme',
]);

// ─── الأنواع ─────────────────────────────────────────────────────────────────

/** نتيجة مسح مفتاح localStorage واحد */
export interface StorePurgeResult {
  key: string;
  removed: number;
  kept: number;
  /** ملاحظة اختيارية: absent / no-seed-hits / corrupt-json-left-untouched ... */
  note?: string;
}

/** نتيجة مسح متجر IndexedDB واحد */
export interface IdbStorePurgeResult {
  store: string;
  removed: number;
  note?: string;
}

/** تقرير التنظيف الكامل — يُسترجع من runIfPending ويُخزَّن ملخصه في العلامة */
export interface CleanupReport {
  applied: boolean;
  skipped?: 'already-applied';
  purgedKeys: StorePurgeResult[];
  purgedStores: IdbStorePurgeResult[];
  legacyKeysRemoved: string[];
  errors: string[];
  startedAt: string;
  finishedAt: string;
}

// ─── أدوات مساعدة عامة ───────────────────────────────────────────────────────

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

/** قراءة localStorage بأمان — تعيد null عند الغياب أو عند تعذر الوصول */
function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function lsSet(key: string, value: string): void {
  localStorage.setItem(key, value);
}

function lsRemove(key: string): void {
  localStorage.removeItem(key);
}

/** هل localStorage متاح وفعّال؟ (node/اختبارات/وضع التصفح الخاص المشدد) */
function lsAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

/** كل مفاتيح localStorage الحالية (فحص آمن) */
function lsAllKeys(): string[] {
  try {
    const out: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k !== null) out.push(k);
    }
    return out;
  } catch {
    return [];
  }
}

function parseJson(raw: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch (err) {
    return { ok: false, error: messageOf(err) };
  }
}

/** استخراج حقل نصي من كائن مجهول بأمان */
function getStringField(obj: unknown, field: string): string | null {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const value = (obj as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : null;
}

/** هل الكائن يحمل أياً من الحقول المطلوبة بقيمة ضمن المجموعة؟ */
function anyFieldIn(obj: unknown, fields: readonly string[], seeds: readonly string[]): boolean {
  return fields.some((f) => {
    const v = getStringField(obj, f);
    return v !== null && seeds.includes(v);
  });
}

/** حماية عميقة: المفاتيح المحمية لا تدخل أي مسح مهما بلغ التشابه */
function isProtectedKey(key: string): boolean {
  return PROTECTED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

// ─── أدوات IndexedDB ─────────────────────────────────────────────────────────

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

// ─── المهاجر ─────────────────────────────────────────────────────────────────

class LegacyDataCleanupService {
  /** الوعد الجاري — يمنع ازدواج التنفيذ داخل نفس الجلسة */
  private inFlight: Promise<CleanupReport> | null = null;

  /** وعد اتصال القاعدة المشتركة (idbCompat يخزّن الاتصال أحادياً هو أيضاً) */
  private dbPromise: Promise<IDBDatabase> | null = null;

  /**
   * نقطة الدخول الوحيدة — تُستدعى من main.tsx قبل التحميل الديناميكي لـ App.
   * لا ترمي إطلاقاً: أي خلل يُرجَع كتقرير فيه errors[] ويُكمَل الإقلاع.
   */
  public runIfPending(): Promise<CleanupReport> {
    if (!this.inFlight) {
      this.inFlight = this.executeSafely().finally(() => {
        this.inFlight = null;
      });
      // تفادي unhandledrejection إن لم يستهلك المتصل الوعد
      this.inFlight.catch(() => undefined);
    }
    return this.inFlight;
  }

  // ── التنفيذ المحصّن ──

  private async executeSafely(): Promise<CleanupReport> {
    const report: CleanupReport = {
      applied: false,
      purgedKeys: [],
      purgedStores: [],
      legacyKeysRemoved: [],
      errors: [],
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
    };
    try {
      await this.execute(report);
    } catch (err) {
      // خط دفاع أخير — execute() نفسه محصّن داخلياً، لكن هنا لا يُسقط الإقلاع مهما حدث
      report.errors.push(`فشل غير متوقع في مهاجر التنظيف: ${messageOf(err)}`);
    }
    report.finishedAt = new Date().toISOString();
    return report;
  }

  private async execute(report: CleanupReport): Promise<void> {
    // 1) فحص علامة التنظيف الواحد
    const marker = this.readMarkerVersion();
    if (marker.found && marker.version !== null && marker.version >= CLEANUP_VERSION) {
      report.applied = false;
      report.skipped = 'already-applied';
      return;
    }
    if (marker.found && marker.version === null) {
      report.errors.push(`علامة التنظيف ${CLEANUP_MARKER_KEY} تالفة — يُعاد التنفيذ (عملية idempotent)`);
    }

    // 2) طور localStorage — كل مفتاح معزول بـ try/catch
    this.purgeLocalStorage(report);

    // 3) طور IndexedDB — فشل فتح القاعدة يُسجّل ولا يمنع البقية
    await this.purgeIndexedDb(report);

    // 4) كتابة علامة الإتمام (حتى لو لم تُمس شيئاً — النظافة حالة نهائية)
    this.writeMarker(report);
    report.applied = true;
  }

  // ── العلامة الواحدة ──

  private readMarkerVersion(): { found: boolean; version: number | null } {
    if (!lsAvailable()) return { found: false, version: null };
    try {
      const raw = lsGet(CLEANUP_MARKER_KEY);
      if (raw === null) return { found: false, version: null };
      const parsed = parseJson(raw);
      if (!parsed.ok) return { found: true, version: null };
      if (parsed.value && typeof parsed.value === 'object' && !Array.isArray(parsed.value)) {
        const version = (parsed.value as Record<string, unknown>).version;
        if (typeof version === 'number') return { found: true, version };
      }
      return { found: true, version: null };
    } catch {
      return { found: true, version: null };
    }
  }

  private writeMarker(report: CleanupReport): void {
    if (!lsAvailable()) return;
    try {
      const summary = {
        purgedKeys: report.purgedKeys.filter((k) => k.removed > 0).length,
        removedRecords: report.purgedKeys.reduce((sum, k) => sum + k.removed, 0),
        purgedStores: report.purgedStores.filter((s) => s.removed > 0).length,
        removedFromStores: report.purgedStores.reduce((sum, s) => sum + s.removed, 0),
        legacyKeysRemoved: report.legacyKeysRemoved.length,
        errors: report.errors.length,
      };
      const marker = {
        appliedAt: new Date().toISOString(),
        version: CLEANUP_VERSION,
        summary,
      };
      lsSet(CLEANUP_MARKER_KEY, JSON.stringify(marker));
    } catch (err) {
      report.errors.push(`تعذر كتابة علامة التنظيف ${CLEANUP_MARKER_KEY}: ${messageOf(err)}`);
    }
  }

  // ── طور localStorage ──

  private purgeLocalStorage(report: CleanupReport): void {
    if (!lsAvailable()) {
      report.purgedKeys.push({
        key: '<localStorage>',
        removed: 0,
        kept: 0,
        note: 'localStorage-unavailable-skipped',
      });
      return;
    }

    // 2أ) المفاتيح القائمة-على-مصفوفة: نصفّي السجلات المطابقة للبذور حصراً
    this.purgeArrayKey(report, 'pfp_national_competitions_v2', (item) =>
      anyFieldIn(item, ['id'], SEED_COMPETITION_IDS)
    );
    this.purgeArrayKey(report, 'pfp_competition_entries_v2', (item) =>
      anyFieldIn(item, ['id'], SEED_ENTRY_IDS)
    );
    this.purgeArrayKey(report, 'pfp_certified_judges_v2', (item) =>
      anyFieldIn(item, ['id'], SEED_JUDGE_IDS)
    );
    this.purgeArrayKey(report, 'pfp_judge_assignments_v2', (item) => {
      // مطابقة المعرّف، أو رمز مهمة من بذور الشيفرة القديمة (بادئات مولّدة + رموز سحرية)
      if (anyFieldIn(item, ['id'], SEED_ASSIGNMENT_IDS)) return true;
      return isSeedDutyCode(getStringField(item, 'dutyCode'));
    });
    this.purgeArrayKey(report, 'pfp_athletics_events_v1', (item) =>
      anyFieldIn(item, ['id'], SEED_EVENT_IDS)
    );
    this.purgeArrayKey(report, 'pfp_lwas_official_news_v1', (item) =>
      // الأخبار المزروعة تُطابق بالمعرّف أو بالعنوان الحرفي (تثبيتات قديمة بلا معرّفات مستقرة)
      anyFieldIn(item, ['id'], SEED_NEWS_IDS) ||
      (() => {
        const title = getStringField(item, 'title');
        return title !== null && SEED_NEWS_TITLES.includes(title);
      })()
    );
    this.purgeArrayKey(report, 'pfp_results_lifecycle_v1', (item) =>
      anyFieldIn(item, ['competitionId'], SEED_COMPETITION_IDS)
    );
    this.purgeArrayKey(report, 'pfp_certified_ticker_results', (item) =>
      anyFieldIn(item, ['competitionId'], SEED_COMPETITION_IDS)
    );
    this.purgeArrayKey(report, 'pfp_manual_timing_history_v1', (item) =>
      anyFieldIn(item, ['competitionId'], SEED_COMPETITION_IDS)
    );
    this.purgeArrayKey(report, 'photo_finish_digital_sheets_v1', (item) =>
      anyFieldIn(item, ['competitionId'], SEED_COMPETITION_IDS)
    );

    // 2ب) قوائم العدائين: زوج الاسم+الصدريات من البذور، أو بادئة العدائين الافتراضيين
    this.purgeArrayKey(report, 'photo_finish_runners', (item) => {
      const name = getStringField(item, 'name');
      if (name !== null && name.startsWith(SEED_ATHLETE_PLACEHOLDER_PREFIX)) return true;
      if (name === null) return false;
      const bibValue = (item as Record<string, unknown>)['bib'];
      if (typeof bibValue !== 'number') return false;
      return SEED_RUNNER_IDENTITIES.some((seed) => seed.name === name && seed.bib === bibValue);
    });

    // 2ج) سلة محذوفات كل رابطة: أي عنصر مُعاد تدويره يحمل هوية بذرة
    this.purgeRecycleBins(report);

    // 2د) ملفات/تخطيط/عمليات مكتب التحكيم المرتبطة بمعرّف منافسة بذري
    this.purgeCompetitionScopedKeys(report);

    // 2هـ) قيم مفردة/خرائط المرجعية النشطة
    this.purgeActiveCompetitionKeys(report);
    this.purgeLeagueCompetitionsSaida(report);

    // 2و) المفاتيح الميتة المهجورة — تُحذف outright
    this.removeLegacyDeadKeys(report);
  }

  /**
   * مسح مفتاح مصفوفة: يبقي السجلات غير البذرية فقط.
   * المفتاح التالف (JSON غير صالح) يُترك بايت-مطابقة ويُبلّغ. عند صفّر المصفوفة
   * يُحذف المفتاح كلياً. عند صفر إصابات لا تُعاد كتابة البايتات إطلاقاً.
   */
  private purgeArrayKey(
    report: CleanupReport,
    key: string,
    isSeedItem: (item: unknown) => boolean
  ): void {
    if (isProtectedKey(key)) return; // حماية عميقة — لا يُفترض حدوثه
    try {
      const raw = lsGet(key);
      if (raw === null) {
        report.purgedKeys.push({ key, removed: 0, kept: 0, note: 'absent' });
        return;
      }
      const parsed = parseJson(raw);
      if (!parsed.ok) {
        report.errors.push(`${key}: JSON غير صالح — تُرك دون تعديل (${parsed.error})`);
        report.purgedKeys.push({ key, removed: 0, kept: 0, note: 'corrupt-json-left-untouched' });
        return;
      }
      if (!Array.isArray(parsed.value)) {
        report.errors.push(`${key}: البنية ليست مصفوفة — تُرك دون تعديل`);
        report.purgedKeys.push({ key, removed: 0, kept: 0, note: 'unexpected-shape-left-untouched' });
        return;
      }
      const items = parsed.value;
      const kept = items.filter((item) => !isSeedItem(item));
      const removed = items.length - kept.length;
      if (removed === 0) {
        report.purgedKeys.push({ key, removed: 0, kept: kept.length, note: 'no-seed-hits' });
        return;
      }
      if (kept.length === 0) {
        lsRemove(key);
        report.purgedKeys.push({ key, removed, kept: 0, note: 'key-removed-empty' });
        return;
      }
      lsSet(key, JSON.stringify(kept));
      report.purgedKeys.push({ key, removed, kept: kept.length });
    } catch (err) {
      report.errors.push(`${key}: فشل المسح — تُرك دون تعديل (${messageOf(err)})`);
      report.purgedKeys.push({ key, removed: 0, kept: 0, note: 'error-left-untouched' });
    }
  }

  /** سلة المحذوفات: pfp_league_recycle_bin_<leagueId> — عناصر تحمل هويات بذور حصراً */
  private purgeRecycleBins(report: CleanupReport): void {
    const keys = lsAllKeys().filter((k) => k.startsWith(RECYCLE_BIN_PREFIX));
    for (const key of keys) {
      this.purgeArrayKey(report, key, (item) => this.isSeedRecycledItem(item));
    }
  }

  /** عنصر سلة محذوفات بذري: هوية/أصل/payload بمعرّف بذرة، أو payload نادي ببذرة كود معروفة */
  private isSeedRecycledItem(item: unknown): boolean {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const record = item as Record<string, unknown>;
    // المعرّفات المباشرة: entityId / الأصل originalId داخل payload
    if (isKnownSeedId(record['entityId'])) return true;
    if (isKnownSeedId(getStringField(record, 'id'))) return true;
    const payload = record['payload'];
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      const payloadRecord = payload as Record<string, unknown>;
      if (isKnownSeedId(payloadRecord['id'])) return true;
      if (isKnownSeedId(payloadRecord['originalId'])) return true;
      if (isKnownSeedId(payloadRecord['entityId'])) return true;
      // payloads الأندية المحذوفة تُعرف برمز النادي — فقط لعناصر نوع club حصراً
      const entityType = getStringField(record, 'entityType');
      if (entityType === 'club') {
        const code = getStringField(payloadRecord, 'code') ?? getStringField(payloadRecord, 'clubCode');
        if (code !== null && SEED_CLUB_CODES.includes(code)) return true;
      }
    }
    return false;
  }

  /** مفاتيح مرفقة بمعرّف منافسة: تخطيط/ملف/عمليات مكتب تحكيم — تُحذف إن كان المعرّف بذرة */
  private purgeCompetitionScopedKeys(report: CleanupReport): void {
    const keys = lsAllKeys();
    for (const key of keys) {
      try {
        if (isProtectedKey(key)) continue;
        let competitionId: string | null = null;
        if (key.startsWith(BUREAU_OPS_PREFIX + '_')) {
          // الصيغتان: <prefix>_<compId> و <prefix>_meta_<compId>
          const suffix = key.slice(BUREAU_OPS_PREFIX.length + 1);
          competitionId = suffix.startsWith('meta_') ? suffix.slice('meta_'.length) : suffix;
        } else if (key.startsWith(PLANNING_PREFIX)) {
          competitionId = key.slice(PLANNING_PREFIX.length);
        } else if (key.startsWith(COMP_FILE_V2_PREFIX)) {
          competitionId = key.slice(COMP_FILE_V2_PREFIX.length);
        } else if (key.startsWith(COMP_FILE_LEGACY_PREFIX)) {
          competitionId = key.slice(COMP_FILE_LEGACY_PREFIX.length);
        } else if (key.startsWith(COMP_FILE_SHORT_PREFIX)) {
          competitionId = key.slice(COMP_FILE_SHORT_PREFIX.length);
        }
        if (competitionId === null || competitionId.length === 0) continue;
        if (!SEED_COMPETITION_IDS.includes(competitionId)) continue; // جراحي: بذور حصراً
        lsRemove(key);
        report.purgedKeys.push({ key, removed: 1, kept: 0, note: 'seed-competition-scoped' });
      } catch (err) {
        report.errors.push(`${key}: فشل مسح مفتاح مرتبط بمنافسة (${messageOf(err)})`);
      }
    }
  }

  /** المفاتيح المرجعية النشطة: المنافسة النشطة + خريطة النشطة لكل رابطة */
  private purgeActiveCompetitionKeys(report: CleanupReport): void {
    // pfp_active_competition_id_v2 — قيمة نصية مفردة (قد تكون JSON مقتبساً على تثبيتات شاذة)
    const activeKey = 'pfp_active_competition_id_v2';
    try {
      const raw = lsGet(activeKey);
      if (raw === null) {
        report.purgedKeys.push({ key: activeKey, removed: 0, kept: 0, note: 'absent' });
      } else {
        let value: string | null = raw;
        if (!SEED_COMPETITION_IDS.includes(value)) {
          const parsed = parseJson(raw);
          if (parsed.ok && typeof parsed.value === 'string') value = parsed.value;
        }
        if (value !== null && SEED_COMPETITION_IDS.includes(value)) {
          lsRemove(activeKey);
          report.purgedKeys.push({ key: activeKey, removed: 1, kept: 0, note: 'seed-reference-dropped' });
        } else {
          report.purgedKeys.push({ key: activeKey, removed: 0, kept: 1, note: 'no-seed-hits' });
        }
      }
    } catch (err) {
      report.errors.push(`${activeKey}: فشل فحص المرجع النشط (${messageOf(err)})`);
    }

    // pfp_active_competition_by_league_v1 — خريطة leagueId → compId
    const byLeagueKey = 'pfp_active_competition_by_league_v1';
    try {
      const raw = lsGet(byLeagueKey);
      if (raw === null) {
        report.purgedKeys.push({ key: byLeagueKey, removed: 0, kept: 0, note: 'absent' });
        return;
      }
      const parsed = parseJson(raw);
      if (!parsed.ok) {
        report.errors.push(`${byLeagueKey}: JSON غير صالح — تُرك دون تعديل (${parsed.error})`);
        report.purgedKeys.push({ key: byLeagueKey, removed: 0, kept: 0, note: 'corrupt-json-left-untouched' });
        return;
      }
      if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
        report.errors.push(`${byLeagueKey}: البنية ليست خريطة — تُرك دون تعديل`);
        report.purgedKeys.push({ key: byLeagueKey, removed: 0, kept: 0, note: 'unexpected-shape-left-untouched' });
        return;
      }
      const map = parsed.value as Record<string, unknown>;
      const keptEntries: Array<[string, unknown]> = [];
      let dropped = 0;
      for (const [leagueId, value] of Object.entries(map)) {
        const stringValue = typeof value === 'string' ? value : null;
        if (stringValue !== null && SEED_COMPETITION_IDS.includes(stringValue)) {
          dropped += 1;
          continue;
        }
        keptEntries.push([leagueId, value]);
      }
      if (dropped === 0) {
        report.purgedKeys.push({
          key: byLeagueKey,
          removed: 0,
          kept: keptEntries.length,
          note: 'no-seed-hits',
        });
        return;
      }
      if (keptEntries.length === 0) {
        lsRemove(byLeagueKey);
        report.purgedKeys.push({ key: byLeagueKey, removed: dropped, kept: 0, note: 'key-removed-empty' });
        return;
      }
      lsSet(byLeagueKey, JSON.stringify(Object.fromEntries(keptEntries)));
      report.purgedKeys.push({ key: byLeagueKey, removed: dropped, kept: keptEntries.length });
    } catch (err) {
      report.errors.push(`${byLeagueKey}: فشل فحص خريطة المرجع النشط (${messageOf(err)})`);
    }
  }

  /**
   * pfp_league_competitions_saida — قد تحمل مصفوفة منافسات (بـ id أو competitionId)
   * أو خريطة مرجعية. تُنقّى حصراً من البذور؛ الصفير يزيل المفتاح كلياً.
   */
  private purgeLeagueCompetitionsSaida(report: CleanupReport): void {
    const key = 'pfp_league_competitions_saida';
    try {
      const raw = lsGet(key);
      if (raw === null) {
        report.purgedKeys.push({ key, removed: 0, kept: 0, note: 'absent' });
        return;
      }
      const parsed = parseJson(raw);
      if (!parsed.ok) {
        report.errors.push(`${key}: JSON غير صالح — تُرك دون تعديل (${parsed.error})`);
        report.purgedKeys.push({ key, removed: 0, kept: 0, note: 'corrupt-json-left-untouched' });
        return;
      }

      if (Array.isArray(parsed.value)) {
        const items = parsed.value;
        const kept = items.filter(
          (item) =>
            !anyFieldIn(item, ['id', 'competitionId'], SEED_COMPETITION_IDS)
        );
        const removed = items.length - kept.length;
        if (removed === 0) {
          report.purgedKeys.push({ key, removed: 0, kept: kept.length, note: 'no-seed-hits' });
          return;
        }
        if (kept.length === 0) {
          lsRemove(key);
          report.purgedKeys.push({ key, removed, kept: 0, note: 'key-removed-empty' });
          return;
        }
        lsSet(key, JSON.stringify(kept));
        report.purgedKeys.push({ key, removed, kept: kept.length });
        return;
      }

      if (parsed.value && typeof parsed.value === 'object') {
        // خريطة: القيمة إما نص معرّف بذرة أو كائن يحمل id/competitionId بذرياً
        const map = parsed.value as Record<string, unknown>;
        const keptEntries: Array<[string, unknown]> = [];
        let dropped = 0;
        for (const [mapKey, value] of Object.entries(map)) {
          const isSeedValue =
            (typeof value === 'string' && SEED_COMPETITION_IDS.includes(value)) ||
            anyFieldIn(value, ['id', 'competitionId'], SEED_COMPETITION_IDS);
          if (isSeedValue) {
            dropped += 1;
            continue;
          }
          keptEntries.push([mapKey, value]);
        }
        if (dropped === 0) {
          report.purgedKeys.push({ key, removed: 0, kept: keptEntries.length, note: 'no-seed-hits' });
          return;
        }
        if (keptEntries.length === 0) {
          lsRemove(key);
          report.purgedKeys.push({ key, removed: dropped, kept: 0, note: 'key-removed-empty' });
          return;
        }
        lsSet(key, JSON.stringify(Object.fromEntries(keptEntries)));
        report.purgedKeys.push({ key, removed: dropped, kept: keptEntries.length });
        return;
      }

      report.errors.push(`${key}: بنية غير متوقعة — تُرك دون تعديل`);
      report.purgedKeys.push({ key, removed: 0, kept: 0, note: 'unexpected-shape-left-untouched' });
    } catch (err) {
      report.errors.push(`${key}: فشل المسح (${messageOf(err)})`);
      report.purgedKeys.push({ key, removed: 0, kept: 0, note: 'error-left-untouched' });
    }
  }

  /** المفاتيح الميتة — صيغ مهجورة كلياً تُحذف outright إن وُجدت */
  private removeLegacyDeadKeys(report: CleanupReport): void {
    for (const key of LEGACY_DEAD_KEYS) {
      try {
        const raw = lsGet(key);
        if (raw === null) continue;
        lsRemove(key);
        report.legacyKeysRemoved.push(key);
      } catch (err) {
        report.errors.push(`${key}: فشل حذف المفتاح الميت (${messageOf(err)})`);
      }
    }
  }

  // ── طور IndexedDB — حصراً عبر idbCompat ──

  /**
   * فتح القاعدة المشتركة عبر idbCompat (probe-then-bump داخلياً) — لا indexedDB.open
   * يدوياً ولا إصدارات خاصة. خطوة الترقية المسجلة فارغة عمداً: المهاجر لا ينشئ
   * متاجر ولا يغيّر المخطط، مسحه بيانات حصراً. الاتصال يُخزَّن مؤقتاً ويعاد فتحه
   * فقط إذا أُعلن ميتاً (isConnectionDead).
   */
  private async ensureDb(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      const dead = await isConnectionDead(this.dbPromise);
      if (!dead) return this.dbPromise;
      this.dbPromise = null;
    }
    const promise = openSharedDatabase(SHARED_DB_NAME, () => {
      /* لا خطوات بنية — مسح البيانات حصراً دون مساس بالمخطط */
    });
    this.dbPromise = promise;
    // تفادي unhandledrejection إن رُفض الوعد قبل استهلاكه
    void promise.catch(() => undefined);
    return promise;
  }

  private async purgeIndexedDb(report: CleanupReport): Promise<void> {
    try {
      if (typeof indexedDB === 'undefined') {
        report.purgedStores.push({ store: SHARED_DB_NAME, removed: 0, note: 'indexeddb-unavailable-skipped' });
        return;
      }
      let db: IDBDatabase;
      try {
        db = await this.ensureDb();
      } catch (err) {
        // فتح محجوب/فاشل — نُخطي طور القاعدة ونُكمل localStorage بدون إسقاط الإقلاع
        report.errors.push(
          `IndexedDB: تعذر فتح ${SHARED_DB_NAME} — طور القاعدة تُخطى (${messageOf(err)})`
        );
        report.purgedStores.push({ store: SHARED_DB_NAME, removed: 0, note: 'db-open-failed-skipped' });
        return;
      }
      // كل متجر معزول بـ try/catch خاص داخل purgeIdbStore
      await this.purgeIdbStore(db, 'competitions', SEED_XC_COMPETITION_IDS, report); // keyPath 'id' (checkpointStorage HEAD)
      await this.purgeIdbStore(db, 'field_event_competitions', SEED_FIELD_COMPETITION_IDS, report); // keyPath 'id' (fieldEventService HEAD)
      await this.purgeIdbStore(db, 'coaches', SEED_COACH_IDS, report); // keyPath 'id' (coachWorkflowService HEAD)
      await this.purgeIdbStore(db, 'competition_registrations', SEED_REGISTRATION_IDS, report); // keyPath 'id' (coachWorkflowService HEAD)
    } catch (err) {
      report.errors.push(`IndexedDB: فشل غير متوقع في طور القاعدة (${messageOf(err)})`);
      report.purgedStores.push({ store: SHARED_DB_NAME, removed: 0, note: 'error-skipped' });
    }
  }

  /**
   * مسح متجر واحد: يقرأ السجلات (readonly) ثم يحذف المفاتيح البذرية حصراً في
   * معاملة readwrite منفصلة. متجر غائب على تثبيت قديم → skip مع ملاحظة.
   */
  private async purgeIdbStore(
    db: IDBDatabase,
    storeName: string,
    seedIds: readonly string[],
    report: CleanupReport
  ): Promise<void> {
    try {
      if (!db.objectStoreNames.contains(storeName)) {
        // تثبيت قديم لم يُنشئ المتجر بعد — لا شيء لمسحه
        report.purgedStores.push({ store: storeName, removed: 0, note: 'store-missing-skipped' });
        return;
      }

      // الطور الأول — قراءة المفاتيح البذرية
      const readTx = db.transaction(storeName, 'readonly');
      const readStore = readTx.objectStore(storeName);
      const keyPath = readStore.keyPath;
      if (typeof keyPath !== 'string' || keyPath.length === 0) {
        report.purgedStores.push({ store: storeName, removed: 0, note: 'unsupported-keypath-skipped' });
        return;
      }
      const records = await requestToPromise<unknown[]>(readStore.getAll());
      const doomedKeys: IDBValidKey[] = [];
      for (const record of records) {
        if (!record || typeof record !== 'object' || Array.isArray(record)) continue;
        const keyValue = (record as Record<string, unknown>)[keyPath];
        if (typeof keyValue === 'string' && seedIds.includes(keyValue)) {
          doomedKeys.push(keyValue);
        }
      }
      if (doomedKeys.length === 0) {
        report.purgedStores.push({ store: storeName, removed: 0, note: 'no-seed-hits' });
        return;
      }

      // الطور الثاني — حذف المفاتيح البذرية فقط
      const writeTx = db.transaction(storeName, 'readwrite');
      const writeStore = writeTx.objectStore(storeName);
      for (const doomedKey of doomedKeys) {
        writeStore.delete(doomedKey);
      }
      await transactionDone(writeTx);
      report.purgedStores.push({ store: storeName, removed: doomedKeys.length });
    } catch (err) {
      report.errors.push(`IndexedDB[${storeName}]: فشل المسح — تُرك دون تعديل (${messageOf(err)})`);
      report.purgedStores.push({ store: storeName, removed: 0, note: 'error-skipped' });
    }
  }
}

/** المهاجر الأحادي — يُستهلك من main.tsx فقط قبل التحميل الديناميكي لـ App */
export const legacyDataCleanupService = new LegacyDataCleanupService();
