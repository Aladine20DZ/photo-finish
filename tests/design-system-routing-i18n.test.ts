import { describe, it, expect } from 'vitest';
import { i18n, DICTIONARY, SupportedLanguage } from '../src/services/i18nService';

describe('Stage 2: Design System, Navigation Shell, Routing & i18n', () => {
  describe('Internationalization & Multilingual Matrix', () => {
    it('verifies all translation keys have valid values for ar, fr, and en', () => {
      const keys = Object.keys(DICTIONARY);
      // المرحلة 8: توسعة القاموس — مفاتيح الواجهة المشتركة (تنقل/حوارات/دورة حياة/مزامنة)
      expect(keys.length).toBeGreaterThan(55);

      for (const key of keys) {
        const item = DICTIONARY[key];
        expect(item.ar).toBeDefined();
        expect(item.ar.trim().length).toBeGreaterThan(0);
        expect(item.fr).toBeDefined();
        expect(item.fr.trim().length).toBeGreaterThan(0);
        expect(item.en).toBeDefined();
        expect(item.en.trim().length).toBeGreaterThan(0);
      }
    });

    it('covers the stage-8 shared-chrome key groups (nav tabs, dialogs, lifecycle, sync)', () => {
      // تبويبات شريط التنقل السبعة
      for (const key of ['nav_tab_public', 'nav_tab_sheets', 'nav_tab_results', 'nav_tab_competitions', 'nav_tab_entries', 'nav_tab_judge_dashboard', 'nav_tab_league']) {
        expect(DICTIONARY[key]).toBeDefined();
      }
      // حوار التأكيد الموحد
      for (const key of ['dialog_confirm_default', 'dialog_cancel_default', 'dialog_confirm_delete']) {
        expect(DICTIONARY[key]).toBeDefined();
      }
      // المراحل القانونية الست لدورة حياة النتائج (المرحلة 5)
      for (const key of ['lifecycle_draft', 'lifecycle_in_progress', 'lifecycle_awaiting_certification', 'lifecycle_official_certified', 'lifecycle_published', 'lifecycle_rejected']) {
        expect(DICTIONARY[key]).toBeDefined();
      }
      // حالات المزامنة الموحدة (المرحلة 4)
      for (const key of ['sync_state_synced', 'sync_state_pending', 'sync_state_syncing']) {
        expect(DICTIONARY[key]).toBeDefined();
      }
    });

    it('translates the shared-chrome keys across the three languages', () => {
      i18n.setLanguage('ar');
      expect(i18n.t('nav_tab_league')).toBe('إدارة الرابطة');
      expect(i18n.t('lifecycle_official_certified')).toBe('معتمد رسمياً');

      i18n.setLanguage('fr');
      expect(i18n.t('nav_tab_league')).toBe('Gestion de la Ligue');
      expect(i18n.t('lifecycle_official_certified')).toBe('Homologué officiellement');

      i18n.setLanguage('en');
      expect(i18n.t('nav_tab_league')).toBe('League Management');
      expect(i18n.t('lifecycle_official_certified')).toBe('Officially Certified');

      i18n.setLanguage('ar');
    });

    it('enforces native RTL for Arabic and LTR for French and English', () => {
      i18n.setLanguage('ar');
      expect(i18n.getLanguage()).toBe('ar');
      expect(i18n.getDirection()).toBe('rtl');

      i18n.setLanguage('fr');
      expect(i18n.getLanguage()).toBe('fr');
      expect(i18n.getDirection()).toBe('ltr');

      i18n.setLanguage('en');
      expect(i18n.getLanguage()).toBe('en');
      expect(i18n.getDirection()).toBe('ltr');

      // Reset back to Arabic
      i18n.setLanguage('ar');
      expect(i18n.getDirection()).toBe('rtl');
    });

    it('translates known keys accurately and falls back gracefully for unknown keys', () => {
      i18n.setLanguage('ar');
      expect(i18n.t('app_name')).toBe('PHOTO FINISH PRO AI');
      expect(i18n.t('save')).toBe('حفظ');

      i18n.setLanguage('fr');
      expect(i18n.t('save')).toBe('Enregistrer');

      i18n.setLanguage('en');
      expect(i18n.t('save')).toBe('Save');

      // Unknown key fallback
      expect(i18n.t('non_existent_key_xyz', 'Default Value')).toBe('Default Value');
      expect(i18n.t('non_existent_key_xyz')).toBe('non_existent_key_xyz');

      // Reset back to Arabic
      i18n.setLanguage('ar');
    });
  });
});
