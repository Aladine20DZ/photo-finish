/**
 * NotificationCenter + ConnectionStatus — مكونات الشل الرسمي (المرحلة 2)
 * ──────────────────────────────────────────────────────────────────────
 * جرس الإشعارات: لوحة منسدلة تعرض الإشعارات الحقيقية من notificationService
 * حالة الاتصال: مؤشر فعلي (navigator.onLine + عدد أحداث الطابور الدائم)
 */

import React, { useEffect, useRef, useState } from 'react';
import { Bell, Wifi, WifiOff, CheckCheck, Trash2, Clock, Trophy, RefreshCw, Plug } from 'lucide-react';
import {
  notificationService,
  AppNotification,
  NotificationKind,
} from '../../services/notificationService';
import { syncQueueService } from '../../services/syncQueueService';

const KIND_ICON: Record<NotificationKind, React.ComponentType<{ className?: string }>> = {
  results: Trophy,
  sync: RefreshCw,
  connection: Plug,
  system: Bell,
};

const SEVERITY_STYLE: Record<AppNotification['severity'], string> = {
  info: 'bg-[var(--brand-green-soft,#E5F5EF)] text-[var(--brand-green,#0B9B72)] border-[var(--brand-green,#0B9B72)]/30',
  success: 'bg-[var(--brand-green-soft,#E5F5EF)] text-[var(--brand-green,#0B9B72)] border-[var(--brand-green,#0B9B72)]/30',
  warning: 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  error: 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
};

function timeAgo(ts: number): string {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `قبل ${s}ث`;
  const m = Math.floor(s / 60);
  if (m < 60) return `قبل ${m}د`;
  const h = Math.floor(m / 60);
  if (h < 24) return `قبل ${h}س`;
  return `قبل ${Math.floor(h / 24)}ي`;
}

/** مؤشر حالة الاتصال الفعلي + الطابور — يستخدم في الشريط العلوي */
export const ConnectionStatus: React.FC = () => {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [pending, setPending] = useState<number>(() => syncQueueService.pendingCount);

  useEffect(() => {
    const goOffline = () => setOnline(false);
    const goOnline = () => setOnline(true);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    const unsub = syncQueueService.subscribe(() => setPending(syncQueueService.pendingCount));
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
      unsub();
    };
  }, []);

  return (
    <div
      className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
        online
          ? 'bg-[var(--brand-green-soft,rgba(24,185,133,.14))] text-[var(--brand-green,#18B985)] border-[var(--brand-green,#18B985)]/40'
          : 'bg-amber-950/50 text-amber-300 border-amber-700/60'
      }`}
      title={
        online
          ? pending > 0
            ? `متصل — ${pending} حدثاً بانتظار التأكيد`
            : 'متصل — المزامنة سليمة'
          : `غير متصل — ${pending} حدثاً محفوظاً محلياً وستُرسل تلقائياً`
      }
      role="status"
      aria-live="polite"
    >
      {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
      <span>{online ? (pending > 0 ? `مزامنة ${pending}` : 'متصل') : `أوفلاين ${pending > 0 ? `• ${pending}` : ''}`}</span>
    </div>
  );
};

/** جرس مركز الإشعارات مع اللوحة المنسدلة */
export const NotificationCenter: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>(() => notificationService.getAll());
  const [unread, setUnread] = useState<number>(() => notificationService.unreadCount());
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = notificationService.subscribe(() => {
      setItems(notificationService.getAll());
      setUnread(notificationService.unreadCount());
    });
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => {
      unsub();
      document.removeEventListener('mousedown', onDocClick);
    };
  }, []);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="relative p-1.5 rounded-lg border border-[var(--border,#2E2E2B)] hover:bg-[var(--surface-2,rgba(255,255,255,0.08))] transition cursor-pointer text-slate-200"
        title="مركز الإشعارات"
        aria-label={`الإشعارات${unread > 0 ? ` — ${unread} غير مقروءة` : ''}`}
        aria-expanded={open}
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent,#F28C28)] text-white text-[9px] font-black flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute top-full left-0 mt-2 w-[320px] max-w-[92vw] bg-[var(--surface,#131E30)] border border-[var(--border,#263650)] rounded-2xl shadow-2xl z-50 overflow-hidden"
          role="dialog"
          aria-label="قائمة الإشعارات"
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border,#263650)]">
            <span className="text-xs font-black text-[var(--ink,#F2F5FA)]">مركز الإشعارات</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => notificationService.markAllRead()}
                className="p-1.5 rounded-lg hover:bg-[var(--surface-2,#1A2940)] text-[var(--ink-2,#B7C3D6)] cursor-pointer"
                title="تعليم الكل كمقروء"
              >
                <CheckCheck className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => notificationService.clear()}
                className="p-1.5 rounded-lg hover:bg-[var(--surface-2,#1A2940)] text-[var(--ink-2,#B7C3D6)] hover:text-[var(--danger,#E56565)] cursor-pointer"
                title="مسح الإشعارات"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="w-6 h-6 mx-auto text-[var(--ink-3,#7C8BA3)] mb-2" />
                <p className="text-xs font-bold text-[var(--ink-2,#B7C3D6)]">لا توجد إشعارات بعد</p>
                <p className="text-[10px] text-[var(--ink-3,#7C8BA3)] mt-1">
                  ستظهر هنا الاعتمادات والمزامنة وحالة الاتصال تلقائياً
                </p>
              </div>
            ) : (
              items.map(n => {
                const Icon = KIND_ICON[n.kind];
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => notificationService.markRead(n.id)}
                    className={`w-full text-right px-3 py-2.5 border-b border-[var(--border,#263650)] last:border-0 flex gap-2.5 transition cursor-pointer ${
                      n.read ? 'opacity-60' : 'bg-[var(--surface-2,#1A2940)]/50'
                    } hover:bg-[var(--surface-2,#1A2940)]`}
                  >
                    <span
                      className={`shrink-0 w-7 h-7 rounded-lg border flex items-center justify-center ${SEVERITY_STYLE[n.severity]}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-[var(--ink,#F2F5FA)] truncate">{n.title}</span>
                        <span className="text-[9px] text-[var(--ink-3,#7C8BA3)] shrink-0 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          {timeAgo(n.createdAt)}
                        </span>
                      </span>
                      <span className="block text-[10px] text-[var(--ink-2,#B7C3D6)] leading-relaxed mt-0.5 line-clamp-2">
                        {n.body}
                      </span>
                    </span>
                    {!n.read && <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-[var(--accent,#F4A340)] mt-1.5" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
