/**
 * themeService — المصدر الوحيد لإدارة الثيمات في PHOTO FINISH PRO V2
 * ─────────────────────────────────────────────────────────────────
 * المرحلة 1 (Design System): كان تبديل الثيم حالة محلية داخل NavShell،
 * مما يعني أن أي مساحة خارج NavShell (الميدان المستقل، النوافذ المنبثقة)
 * لا تملك وسيلة موحدة لتغيير الثيم أو الاشتراك في تغيّره.
 *
 * الثيمات الثلاثة المعتمدة:
 *  - dark:    الوضع الداكن الرسمي (المكتب/الليل)
 *  - sunlight: الوضع الميداني عالي التباين تحت الشمس (لا يُلمس من هوية المكتب)
 *  - light:   الوضع النهاري الأنيق
 *
 * التوافق: نفس مفتاح التخزين القديم photo_finish_theme — التثبيتات القديمة
 * تحتفظ باختيارها دون ترحيل. صنوف documentElement كما كانت (.dark/.sunlight/.light).
 */

export type ThemeName = 'dark' | 'sunlight' | 'light';

const STORAGE_KEY = 'photo_finish_theme';
const CYCLE_ORDER: ThemeName[] = ['dark', 'sunlight', 'light'];

function readStoredTheme(): ThemeName {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'dark' || v === 'sunlight' || v === 'light') return v;
  } catch { /* SSR/خصوصية — تجاهل */ }
  return 'dark';
}

function applyTheme(theme: ThemeName): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('sunlight', 'light', 'dark');
  if (theme === 'sunlight') root.classList.add('sunlight');
  else if (theme === 'light') root.classList.add('light');
  else root.classList.add('dark');
}

class ThemeServiceImpl {
  private current: ThemeName = 'dark';
  private listeners = new Set<(t: ThemeName) => void>();
  private initialized = false;

  /** تهيئة لازمة مرة واحدة عند بدء التطبيق (تستدعى من AppRoot أيضاً لحماية الميدان المستقل) */
  init(): ThemeName {
    if (this.initialized) return this.current;
    this.initialized = true;
    this.current = readStoredTheme();
    applyTheme(this.current);
    return this.current;
  }

  get(): ThemeName {
    if (!this.initialized) return this.init();
    return this.current;
  }

  set(theme: ThemeName): void {
    this.init();
    if (theme === this.current) return;
    this.current = theme;
    applyTheme(theme);
    try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* تجاهل */ }
    this.listeners.forEach(l => { try { l(theme); } catch { /* معزل */ } });
  }

  /** الدورة الرسمية: داكن ← شمس ← نهاري ← داكن */
  cycle(): ThemeName {
    const idx = CYCLE_ORDER.indexOf(this.get());
    const next = CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
    this.set(next);
    return next;
  }

  subscribe(listener: (t: ThemeName) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
}

export const themeService = new ThemeServiceImpl();

/**
 * تهيئة فورية عند تحميل الوحدة — تحمي الميدان المستقل والنسخ القديمة
 * من وميض ثيم خاطئ (FOUC) قبل ركوب React
 */
themeService.init();
