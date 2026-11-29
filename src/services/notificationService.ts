/**
 * notificationService — مركز الإشعارات الموحد (المرحلة 2 — Application Shell)
 * ───────────────────────────────────────────────────────────────────────────
 * يجمع الأحداث الحقيقية من مصادر النظام الموجودة في مكان واحد:
 *  - نتائج دورة الحياة (اعتماد/نشر) عبر حدث pfp:results-lifecycle-changed
 *  - الطابور الدائم للمزامنة (أحداث منتظرة/أخطاء) عبر syncQueueService.subscribe
 *  - الاتصال (انقطاع/عودة) عبر navigator.onLine
 *
 * قواعد MASTER PROMPT: لا إشعارات وهمية ولا بيانات تجريبية — كل إشعار
 * يأتي من حدث فعلي في النظام. لا تكرار (معرف لكل إشعار)، وسقف تخزين ثابت.
 */

import { syncQueueService } from './syncQueueService';

export type NotificationKind = 'results' | 'sync' | 'connection' | 'system';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  severity: 'info' | 'success' | 'warning' | 'error';
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
}

const STORAGE_KEY = 'pfp_notifications_v1';
const MAX_NOTIFICATIONS = 60;

class NotificationServiceImpl {
  private items: AppNotification[] = [];
  private listeners = new Set<() => void>();
  private booted = false;
  private lastOfflineState = true; // يبدأ غير متصل حتى يثبت العكس — يمنع إشعار "عودة" زائف عند الإقلاع

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) this.items = (JSON.parse(raw) as AppNotification[]).slice(0, MAX_NOTIFICATIONS);
    } catch { /* تخزين غير متاح */ }
  }

  private persist(): void {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items)); } catch { /* تجاهل */ }
  }

  private notify(): void {
    this.listeners.forEach(l => { try { l(); } catch { /* معزل */ } });
  }

  /** ربط المصادر الحقيقية — يستدعى مرة واحدة من AppRoot */
  boot(): void {
    if (this.booted || typeof window === 'undefined') return;
    this.booted = true;
    this.load();
    this.lastOfflineState = !navigator.onLine;

    // 1) دورة حياة النتائج — اعتماد/نشر حقيقي
    window.addEventListener('pfp:results-lifecycle-changed', (e) => {
      const ev = (e as CustomEvent).detail as { action?: string; entityLabel?: string; stage?: string } | undefined;
      if (!ev) return;
      if (ev.action === 'certify') {
        this.push({
          kind: 'results',
          severity: 'success',
          title: 'اعتماد رسمي',
          body: `تم اعتماد النتائج رسمياً${ev.entityLabel ? ` — ${ev.entityLabel}` : ''}`,
        });
      } else if (ev.action === 'publish') {
        this.push({
          kind: 'results',
          severity: 'info',
          title: 'نشر النتائج',
          body: `النتائج منشورة على البوابة${ev.entityLabel ? ` — ${ev.entityLabel}` : ''}`,
        });
      } else if (ev.action === 'reject') {
        this.push({
          kind: 'results',
          severity: 'warning',
          title: 'رفض نتائج',
          body: `أُعيدت النتائج للمراجعة${ev.entityLabel ? ` — ${ev.entityLabel}` : ''}`,
        });
      }
    });

    // 2) الطابور الدائم — أحداث منتظرة وأخطاء إرسال
    let lastPending = -1;
    let lastError: string | null = null;
    syncQueueService.subscribe(() => {
      const stats = syncQueueService.getStats();
      if (lastPending >= 0 && stats.pending > lastPending && stats.pending > 0) {
        // نبّه فقط عند تجاوز عتبة تجمّع ملموس (5+) — الحركة الطبيعية لا إشعار لها
        if (stats.pending === 5 || (stats.pending > 5 && stats.pending - lastPending >= 5)) {
          this.push({
            kind: 'sync',
            severity: 'warning',
            title: 'أحداث ميدانية بانتظار المزامنة',
            body: `${stats.pending} حدثاً محفوظاً محلياً وسيُرسل تلقائياً عند الاتصال`,
          });
        }
      }
      lastPending = stats.pending;
      if (stats.lastError && stats.lastError !== lastError) {
        lastError = stats.lastError;
        this.push({
          kind: 'sync',
          severity: 'error',
          title: 'خطأ مزامنة',
          body: stats.lastError,
        });
      }
    });

    // 3) الاتصال — انقطاع/عودة فعليان
    window.addEventListener('offline', () => {
      this.lastOfflineState = true;
      this.push({
        kind: 'connection',
        severity: 'warning',
        title: 'انقطاع الاتصال',
        body: 'العمل الميداني مستمر — كل الأحداث محفوظة محلياً وستُزامن تلقائياً',
      });
    });
    window.addEventListener('online', () => {
      if (this.lastOfflineState) {
        this.push({
          kind: 'connection',
          severity: 'success',
          title: 'عاد الاتصال',
          body: 'جارٍ استئناف المزامنة وإرسال الأحداث المنتظرة',
        });
        this.lastOfflineState = false;
      }
    });
  }

  private push(n: { kind: NotificationKind; severity: AppNotification['severity']; title: string; body: string }): void {
    const item: AppNotification = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
      read: false,
      ...n,
    };
    // منع التكرار المباشر (نفس العنوان خلال 10 ثوانٍ)
    const recent = this.items[0];
    if (recent && recent.title === item.title && item.createdAt - recent.createdAt < 10_000) return;
    this.items = [item, ...this.items].slice(0, MAX_NOTIFICATIONS);
    this.persist();
    this.notify();
  }

  getAll(): AppNotification[] { return this.items; }

  unreadCount(): number { return this.items.filter(i => !i.read).length; }

  markAllRead(): void {
    this.items = this.items.map(i => ({ ...i, read: true }));
    this.persist();
    this.notify();
  }

  markRead(id: string): void {
    this.items = this.items.map(i => (i.id === id ? { ...i, read: true } : i));
    this.persist();
    this.notify();
  }

  clear(): void {
    this.items = [];
    this.persist();
    this.notify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
}

export const notificationService = new NotificationServiceImpl();
