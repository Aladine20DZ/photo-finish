import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Design System Track Pro (World Athletics Style) Tokens & Components', () => {
  beforeEach(() => {
    let store: Record<string, string> = {};
    (globalThis as any).localStorage = {
      getItem: (key: string) => store[key] || null,
      setItem: (key: string, val: string) => { store[key] = String(val); },
      removeItem: (key: string) => { delete store[key]; },
      clear: () => { store = {}; },
      length: 0,
      key: () => null,
    };
    (globalThis as any).window = globalThis;
    (globalThis as any).document = {
      documentElement: {
        setAttribute: () => {},
        classList: {
          add: () => {},
          remove: () => {},
        },
      },
    };
  });

  it('verifies LWAS V2 identity tokens are present in src/index.css', () => {
    const cssPath = path.resolve(__dirname, '../src/index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf-8');
    // عقد الهوية الرسمية V2 (MASTER PROMPT — القسم الثالث): كحلي + أخضر تقني + برتقالي المنافسات
    expect(cssContent).toContain('--bg: #F4F6FA');
    expect(cssContent).toContain('--block: #101D35');
    expect(cssContent).toContain('--brand-navy: #101D35');
    expect(cssContent).toContain('--brand-navy-2: #1C2D4B');
    expect(cssContent).toContain('--brand-green: #0B9B72');
    expect(cssContent).toContain('--brand-orange: #F28C28');
    expect(cssContent).toContain('--brand-blue: #2676D9');
    expect(cssContent).toContain('--brand-red: #D94848');
    expect(cssContent).toContain('--accent: #F28C28');
    expect(cssContent).toContain('--success: #0B9B72');
    expect(cssContent).toContain('--danger: #D94848');
    expect(cssContent).toContain('--info: #2676D9');
    expect(cssContent).toContain('--ink: #172338');
    expect(cssContent).toContain('--border: #E3E8EF');
    expect(cssContent).toContain('--radius-sm: 4px');
    // الوضع الداكن الرسمي V2
    expect(cssContent).toContain('--bg: #0B1220');
    expect(cssContent).toContain('--surface: #131E30');
    // الخطوط الذاتية المضيفة مثبتة كعقد
    expect(cssContent).toContain("@import \"./styles/fonts.css\"");
    expect(fs.existsSync(path.resolve(__dirname, '../src/styles/fonts.css'))).toBe(true);
    // ملفات الخطوط موجودة فعلياً في public/fonts
    expect(fs.existsSync(path.resolve(__dirname, '../public/fonts/ibm-plex-sans-arabic-400-arabic.woff2'))).toBe(true);
    expect(fs.existsSync(path.resolve(__dirname, '../public/fonts/inter-400-latin.woff2'))).toBe(true);
  });

  it('themeService is the single source of truth for theme cycling', async () => {
    const { themeService } = await import('../src/services/themeService');
    expect(themeService).toBeDefined();
    expect(typeof themeService.cycle).toBe('function');
    expect(typeof themeService.subscribe).toBe('function');
    expect(['dark', 'sunlight', 'light']).toContain(themeService.get());
    const next = themeService.cycle();
    expect(['dark', 'sunlight', 'light']).toContain(next);
    // الرجوع للوضع الافتراضي الرسمي
    themeService.set('dark');
    expect(themeService.get()).toBe('dark');
  });

  it('leagueIdentity is the single source of truth for LWAS branding', async () => {
    const { leagueIdentity, DEFAULT_LEAGUE_IDENTITY } = await import('../src/config/leagueIdentity');
    expect(leagueIdentity.get().acronym).toBe('LWAS');
    expect(leagueIdentity.get().fullName).toContain('سعيدة');
    // قابلية التعديل من إعدادات الرابطة (المرحلة 4 توصل الواجهة)
    leagueIdentity.update({ contactEmail: 'test@lwas.dz' });
    expect(leagueIdentity.get().contactEmail).toBe('test@lwas.dz');
    leagueIdentity.reset();
    expect(leagueIdentity.get().contactEmail).toBe(DEFAULT_LEAGUE_IDENTITY.contactEmail);
  });

  it('exposes all design system components including Card, RankBadge, StatusPill, PageHeader', async () => {
    const ds = await import('../src/components/design-system');
    // New World Athletics core components
    expect(ds.Card).toBeDefined();
    expect(ds.RankBadge).toBeDefined();
    expect(ds.StatusPill).toBeDefined();
    expect(ds.PageHeader).toBeDefined();
    // Legacy backwards-compatibility alias
    expect(ds.GlassCard).toBeDefined();
    // High-density & athletic components
    expect(ds.StatsCard).toBeDefined();
    expect(ds.Button).toBeDefined();
    expect(ds.Input).toBeDefined();
    expect(ds.Select).toBeDefined();
    expect(ds.Table).toBeDefined();
    expect(ds.Modal).toBeDefined();
    expect(ds.Drawer).toBeDefined();
    expect(ds.ToastContainer).toBeDefined();
    expect(ds.Tabs).toBeDefined();
    expect(ds.Badge).toBeDefined();
    expect(ds.EmptyState).toBeDefined();
    expect(ds.SplitLayout).toBeDefined();
    expect(ds.Stepper).toBeDefined();
    expect(ds.Timeline).toBeDefined();
    expect(ds.GlassLoginPage).toBeDefined();
    expect(ds.DesignSystemShowcase).toBeDefined();
  }, 120000);

  it('strictly verifies zero occurrences of backdrop-filter or backdrop-blur in all src/ files', () => {
    const srcDir = path.resolve(__dirname, '../src');
    const violations: { file: string; line: number; text: string }[] = [];

    function scanDir(dir: string) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(fullPath);
        } else if (/\.(tsx?|css)$/.test(entry.name)) {
          const content = fs.readFileSync(fullPath, 'utf-8');
          const lines = content.split('\n');
          lines.forEach((line, index) => {
            if (/backdrop-filter|backdrop-blur/i.test(line)) {
              violations.push({
                file: path.relative(srcDir, fullPath),
                line: index + 1,
                text: line.trim(),
              });
            }
          });
        }
      }
    }

    scanDir(srcDir);
    expect(violations, `Found forbidden backdrop-filter/backdrop-blur in: ${JSON.stringify(violations, null, 2)}`).toHaveLength(0);
  });
});
