/**
 * leagueIdentity — المصدر الوحيد لهوية الرابطة (الاسم/الشعار/الجهة/الموسم)
 * ─────────────────────────────────────────────────────────────────────────
 * المرحلة 1 (Design System): كانت هوية LWAS مكتوبة جامدة في 4 مواضع
 * (NavShell 178/184/359-366، lwasService.LWAS_IDENTITY، App.tsx:257، AdminPortal).
 * هذه الوحدة تحوّل الهوية إلى إعدادات قابلة للتعديل من حساب الرابطة
 * (المرحلة 4 توصل واجهة الإعدادات) مع بقائها قيمتها الافتراضية الرسمية LWAS.
 *
 * قواعد MASTER PROMPT المطبقة هنا:
 *  - لا بيانات تشغيلية وهمية: الهوية إعداد تنظيمي وليست بيانات رياضية.
 *  - الشعار والاسم قابلان للتعديل من إعدادات الرابطة (قسم الهوية البصرية).
 */

export interface LeagueIdentity {
  /** الاسم الرسمي الكامل للرابطة */
  fullName: string;
  /** الاختصار الرسمي المعتمد */
  acronym: string;
  /** الاسم المعروض في الترويسات المختصرة */
  displayName: string;
  /** شعار نصف وصفي للعروض الرسمية */
  tagline: string;
  /** الموسم الرياضي الحالي بصيغة YYYY/YYYY */
  season: string;
  /** مكان التنظيم الافتراضي للوثائق الرسمية (ولاية) */
  wilaya: string;
  /** معلومات الاتصال الرسمية (ترويسة الوثائق) — فارغة افتراضياً حتى يدخلها مسؤول الرابطة */
  contactEmail: string;
  contactPhone: string;
  /** مسار الشعار في public/ أو DataURL مرفوع من الإعدادات */
  logoUrl: string;
}

const STORAGE_KEY = 'pfp_league_identity_v1';

/** الهوية الافتراضية الرسمية — LWAS (قابلة للتعديل من الإعدادات، ليست بيانات تشغيلية) */
export const DEFAULT_LEAGUE_IDENTITY: LeagueIdentity = {
  fullName: 'الرابطة الولائية لألعاب القوى - سعيدة',
  acronym: 'LWAS',
  displayName: 'رابطة سعيدة لألعاب القوى',
  tagline: 'المنصة الرسمية للمنافسات والتحكيم',
  season: '2025/2026',
  wilaya: 'سعيدة',
  contactEmail: '',
  contactPhone: '',
  logoUrl: '/logo.svg',
};

class LeagueIdentityServiceImpl {
  private cache: LeagueIdentity | null = null;
  private listeners = new Set<(id: LeagueIdentity) => void>();

  get(): LeagueIdentity {
    if (this.cache) return this.cache;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LeagueIdentity>;
        this.cache = { ...DEFAULT_LEAGUE_IDENTITY, ...parsed };
        return this.cache;
      }
    } catch { /* تخزين غير متاح — الهوية الافتراضية */ }
    return DEFAULT_LEAGUE_IDENTITY;
  }

  /** تحديث جزئي — تُستدعى من إعدادات الرابطة؛ يسجل تغييراً للواجهات المشتركة */
  update(patch: Partial<LeagueIdentity>): LeagueIdentity {
    const next = { ...this.get(), ...patch };
    this.cache = next;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* تجاهل */ }
    this.listeners.forEach(l => { try { l(next); } catch { /* معزل */ } });
    return next;
  }

  /** إعادة الافتراضي (استخدام إداري) */
  reset(): LeagueIdentity {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* تجاهل */ }
    this.cache = null;
    return this.get();
  }

  subscribe(listener: (id: LeagueIdentity) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** سطر ترويسة الوثائق الرسمية: الاسم الكامل + الاختصار + الموسم */
  documentHeader(): string {
    const id = this.get();
    const contact = [id.contactEmail, id.contactPhone].filter(Boolean).join(' • ');
    return contact
      ? `${id.fullName} (${id.acronym}) — الموسم ${id.season} — ${contact}`
      : `${id.fullName} (${id.acronym}) — الموسم ${id.season}`;
  }
}

export const leagueIdentity = new LeagueIdentityServiceImpl();
