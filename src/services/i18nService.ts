/**
 * PHOTO FINISH PRO AI — Multilingual & RTL Internationalization Engine (Stage 2)
 * Native RTL support for Arabic, with instant switching to French and English.
 */

import { useState, useEffect } from 'react';

export type SupportedLanguage = 'ar' | 'fr' | 'en';
export type TextDirection = 'rtl' | 'ltr';

export interface Translations {
  [key: string]: {
    ar: string;
    fr: string;
    en: string;
  };
}

export const DICTIONARY: Translations = {
  // Navigation
  app_name: {
    ar: 'PHOTO FINISH PRO AI',
    fr: 'PHOTO FINISH PRO AI',
    en: 'PHOTO FINISH PRO AI'
  },
  app_tagline: {
    ar: 'المنصة الذكية لإدارة وتحكيم وتوقيت ألعاب القوى',
    fr: 'Plateforme Intelligente de Gestion et Chronométrage d’Athlétisme',
    en: 'Smart Athletics Management, Judging & Timing Platform'
  },
  nav_public: {
    ar: 'البوابة العامة والنتائج',
    fr: 'Portail Public & Résultats',
    en: 'Public Portal & Results'
  },
  nav_league: {
    ar: 'إدارة الرابطة والاتحاد',
    fr: 'Suite Exécutive Ligue',
    en: 'League Executive Suite'
  },
  nav_coach: {
    ar: 'بوابة المدربين والأندية',
    fr: 'Portail Entraîneurs & Clubs',
    en: 'Coaches & Clubs Portal'
  },
  nav_field: {
    ar: 'وضع المنافسة والمضمار',
    fr: 'Mode Compétition & Piste',
    en: 'Competition & Field Mode'
  },
  nav_ai: {
    ar: 'المساعد الذكي والتحليلات',
    fr: 'Assistant IA & Analyses',
    en: 'AI Assistant & Analytics'
  },
  nav_admin: {
    ar: 'الإدارة والتراخيص',
    fr: 'Administration & Licences',
    en: 'Admin & Licenses'
  },

  // Status & Sync
  status_online: {
    ar: 'سحابة Supabase متصلة',
    fr: 'Supabase Connecté',
    en: 'Supabase Online'
  },
  status_offline: {
    ar: 'وضع ميداني دون اتصال (أوفلاين)',
    fr: 'Mode Terrain Hors-Ligne',
    en: 'Offline Field Mode'
  },
  status_synced: {
    ar: 'البيانات متزامنة',
    fr: 'Données Synchronisées',
    en: 'Data Synced'
  },
  syncing: {
    ar: 'جارٍ المزامنة...',
    fr: 'Synchronisation...',
    en: 'Syncing...'
  },

  // Roles
  role_super_admin: {
    ar: 'المدير العام للمنظومة',
    fr: 'Super Administrateur',
    en: 'Super Admin'
  },
  role_league_admin: {
    ar: 'مدير الرابطة / الاتحاد',
    fr: 'Administrateur Ligue',
    en: 'League Admin'
  },
  role_chief_judge: {
    ar: 'رئيس هيئة التحكيم',
    fr: 'Juge-Arbitre en Chef',
    en: 'Chief Judge'
  },
  role_field_judge: {
    ar: 'حكم ميداني / ميقاتي',
    fr: 'Juge de Terrain',
    en: 'Field Judge'
  },
  role_timing_operator: {
    ar: 'مشغّل كاميرا Photo Finish',
    fr: 'Opérateur Photo Finish',
    en: 'Timing Operator'
  },
  role_club_coach: {
    ar: 'مدرب نادي معتمد',
    fr: 'Entraîneur de Club',
    en: 'Club Coach'
  },
  role_public_viewer: {
    ar: 'مشاهد / زائر',
    fr: 'Visiteur Public',
    en: 'Public Viewer'
  },

  // Common Actions
  save: { ar: 'حفظ', fr: 'Enregistrer', en: 'Save' },
  cancel: { ar: 'إلغاء', fr: 'Annuler', en: 'Cancel' },
  confirm: { ar: 'تأكيد', fr: 'Confirmer', en: 'Confirm' },
  close: { ar: 'إغلاق', fr: 'Fermer', en: 'Close' },
  search: { ar: 'بحث...', fr: 'Rechercher...', en: 'Search...' },
  export_pdf: { ar: 'تصدير PDF رسمي', fr: 'Exporter PDF Officiel', en: 'Export Official PDF' },
  export_csv: { ar: 'تصدير Excel CSV', fr: 'Exporter Excel CSV', en: 'Export Excel CSV' },
  filter: { ar: 'تصفية', fr: 'Filtrer', en: 'Filter' },
  live_badge: { ar: 'مباشر 🔴', fr: 'EN DIRECT 🔴', en: 'LIVE 🔴' },
  certified_badge: { ar: 'معتمد رسمياً ⚖️', fr: 'Homologué Officiel ⚖️', en: 'Officially Certified ⚖️' },

  // ─── المرحلة 8: مفاتيح الواجهة المشتركة (شريط التنقل، الحوارات، دورة الحياة) ───

  // شريط التنقل الرئيسي (NavShell — يطابق مسارات /field و /portal)
  nav_tab_public: { ar: 'الرئيسية', fr: 'Accueil', en: 'Home' },
  nav_tab_sheets: { ar: 'أوراق النتائج الرقمية', fr: 'Feuilles de Résultats', en: 'Digital Result Sheets' },
  nav_tab_results: { ar: 'النتائج المعتمدة', fr: 'Résultats Officiels', en: 'Official Results' },
  nav_tab_competitions: { ar: 'المنافسات والرزنامة', fr: 'Compétitions & Calendrier', en: 'Competitions & Schedule' },
  nav_tab_entries: { ar: 'النوادي والرياضيون', fr: 'Clubs & Athlètes', en: 'Clubs & Athletes' },
  nav_tab_judge_dashboard: { ar: 'مساحة الحكم الميداني', fr: 'Espace Juge de Terrain', en: 'Field Judge Workspace' },
  nav_tab_league: { ar: 'إدارة الرابطة', fr: 'Gestion de la Ligue', en: 'League Management' },
  nav_no_active_competition: { ar: 'لا توجد منافسة نشطة', fr: 'Aucune compétition active', en: 'No active competition' },
  nav_open_gates: { ar: 'دخول البوابات 🔐', fr: 'Accès Portails 🔐', en: 'Portal Access 🔐' },
  nav_manual_timing: { ar: 'توقيت يدوي', fr: 'Chrono Manuel', en: 'Manual Timing' },
  nav_duty_code: { ar: 'كود المهمة 🔑', fr: 'Code de Mission 🔑', en: 'Duty Code 🔑' },

  // حوار التأكيد الموحد (بديل window.confirm)
  dialog_confirm_default: { ar: 'تأكيد', fr: 'Confirmer', en: 'Confirm' },
  dialog_cancel_default: { ar: 'إلغاء', fr: 'Annuler', en: 'Cancel' },
  dialog_confirm_delete: { ar: 'نعم، احذف', fr: 'Oui, supprimer', en: 'Yes, delete' },
  dialog_title_confirm: { ar: 'تأكيد الإجراء', fr: 'Confirmer l’action', en: 'Confirm Action' },

  // دورة حياة النتائج الموحدة (مرحلة 5 — المراحل القانونية الست)
  lifecycle_draft: { ar: 'مسودة', fr: 'Brouillon', en: 'Draft' },
  lifecycle_in_progress: { ar: 'قيد التحكيم', fr: 'En cours de jugement', en: 'In Progress' },
  lifecycle_awaiting_certification: { ar: 'بانتظار الاعتماد', fr: 'En attente d’homologation', en: 'Awaiting Certification' },
  lifecycle_official_certified: { ar: 'معتمد رسمياً', fr: 'Homologué officiellement', en: 'Officially Certified' },
  lifecycle_published: { ar: 'منشور رسمياً', fr: 'Publié officiellement', en: 'Officially Published' },
  lifecycle_rejected: { ar: 'مرفوض', fr: 'Rejeté', en: 'Rejected' },

  // المزامنة الموحدة (مرحلة 4)
  sync_pending_badge: { ar: 'عملية بانتظار المزامنة', fr: 'opération(s) en attente de synchronisation', en: 'operation(s) pending sync' },
  sync_state_synced: { ar: 'متزامن', fr: 'Synchronisé', en: 'Synced' },
  sync_state_pending: { ar: 'معلّق', fr: 'En attente', en: 'Pending' },
  sync_state_syncing: { ar: 'جارٍ الإرسال', fr: 'Envoi en cours', en: 'Syncing' },

  // أفعال متكررة في الشاشات الميدانية
  action_certify: { ar: 'اعتماد رسمي', fr: 'Homologuer', en: 'Certify' },
  action_reopen: { ar: 'إعادة الفتح', fr: 'Réouvrir', en: 'Reopen' },
  action_publish: { ar: 'نشر رسمي', fr: 'Publier', en: 'Publish' },
  action_export: { ar: 'تصدير', fr: 'Exporter', en: 'Export' },
  action_copy: { ar: 'نسخ', fr: 'Copier', en: 'Copy' },
  action_delete: { ar: 'حذف', fr: 'Supprimer', en: 'Delete' },
  action_exit: { ar: 'المنصة الرئيسية', fr: 'Plateforme principale', en: 'Main Platform' }
};

const STORAGE_LANG_KEY = 'pfp_preferred_language_v1';

class I18nManager {
  private currentLanguage: SupportedLanguage = 'ar';
  private listeners: Set<(lang: SupportedLanguage) => void> = new Set();

  constructor() {
    if (typeof localStorage !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_LANG_KEY) as SupportedLanguage;
        if (saved && ['ar', 'fr', 'en'].includes(saved)) {
          this.currentLanguage = saved;
        }
      } catch {}
    }
    this.applyDocumentDirection();
  }

  public getLanguage(): SupportedLanguage {
    return this.currentLanguage;
  }

  public getDirection(): TextDirection {
    return this.currentLanguage === 'ar' ? 'rtl' : 'ltr';
  }

  public setLanguage(lang: SupportedLanguage): void {
    if (this.currentLanguage === lang) return;
    this.currentLanguage = lang;
    if (typeof localStorage !== 'undefined') {
      try { localStorage.setItem(STORAGE_LANG_KEY, lang); } catch {}
    }
    this.applyDocumentDirection();
    this.listeners.forEach(fn => fn(lang));
  }

  public t(key: string, fallback?: string): string {
    const entry = DICTIONARY[key];
    if (!entry) return fallback || key;
    return entry[this.currentLanguage] || entry.ar || fallback || key;
  }

  public subscribe(fn: (lang: SupportedLanguage) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private applyDocumentDirection(): void {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = this.currentLanguage;
      document.documentElement.dir = this.getDirection();
    }
  }
}

export const i18n = new I18nManager();

/**
 * React Hook for multilingual translation in components
 */
export function useTranslation() {
  const [lang, setLang] = useState<SupportedLanguage>(() => i18n.getLanguage());

  useEffect(() => {
    return i18n.subscribe((newLang) => setLang(newLang));
  }, []);

  return {
    lang,
    dir: i18n.getDirection(),
    t: (key: string, fallback?: string) => i18n.t(key, fallback),
    setLanguage: (newLang: SupportedLanguage) => i18n.setLanguage(newLang)
  };
}
