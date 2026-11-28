/**
 * PHOTO FINISH PRO AI — Global Dialogs Host (Stage 7)
 * ===================================================
 * مضيف واحد مشترك يُثبَّت مرة واحدة في AppRoot:
 * - GlobalToastHost: يعرض إشعارات toastService عبر ToastContainer.
 * - GlobalConfirmHost: يعرض حوار تأكيد confirmService (بديل window.confirm).
 * يعمل فوق كل الشاشات (المنصة العامة، فضاء الميدان، بوابة الإدارة).
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { ToastContainer, ToastItem } from './Toast';
import { toast } from '../../services/toastService';
import { confirmService, ConfirmRequest } from '../../services/confirmService';
import { i18n } from '../../services/i18nService';

const t = (key: string, fallback: string): string => i18n.t(key, fallback);

export const GlobalToastHost: React.FC = () => {
  const [items, setItems] = useState<ToastItem[]>(() => toast.getItems());

  useEffect(() => {
    const sync = () => setItems(toast.getItems());
    sync();
    return toast.subscribe(sync);
  }, []);

  return <ToastContainer toasts={items} onDismiss={(id) => toast.dismiss(id)} />;
};

export const GlobalConfirmHost: React.FC = () => {
  const [active, setActive] = useState<ConfirmRequest | null>(() => {
    const a = confirmService.getActive();
    return a ? { title: a.title, message: a.message, danger: a.danger, confirmLabel: a.confirmLabel, cancelLabel: a.cancelLabel } : null;
  });
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const sync = () => {
      const a = confirmService.getActive();
      setActive(a ? { title: a.title, message: a.message, danger: a.danger, confirmLabel: a.confirmLabel, cancelLabel: a.cancelLabel } : null);
    };
    sync();
    return confirmService.subscribe(sync);
  }, []);

  // تركيز زر التأكيد عند الفتح + اختصارات لوحة المفاتيح
  useEffect(() => {
    if (!active) return;
    confirmButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        confirmService.answer(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        confirmService.answer(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  const answer = useCallback((ok: boolean) => confirmService.answer(ok), []);

  if (!active) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4 overflow-y-auto"
      dir="rtl"
      role="presentation"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={active.title}
        className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-slate-100 my-auto"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              active.danger
                ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
            }`}
          >
            {active.danger ? <AlertTriangle className="w-5 h-5" /> : <HelpCircle className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <h3 className="font-black text-sm sm:text-base text-white">{active.title}</h3>
            {active.message && (
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed whitespace-pre-line">{active.message}</p>
            )}
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            ref={confirmButtonRef}
            type="button"
            onClick={() => answer(true)}
            className={`flex-1 py-3 rounded-xl font-black text-xs transition-all cursor-pointer ${
              active.danger
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-950/50'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/50'
            }`}
          >
            {active.confirmLabel || t('dialog_confirm_default', 'تأكيد')}
          </button>
          <button
            type="button"
            onClick={() => answer(false)}
            className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors cursor-pointer"
          >
            {active.cancelLabel || t('dialog_cancel_default', 'إلغاء')}
          </button>
        </div>
      </div>
    </div>
  );
};

/** مضيف واحد يجمع الإشعارات وحوار التأكيد — يُثبَّت في AppRoot فقط */
export const GlobalDialogsHost: React.FC = () => {
  return (
    <>
      <GlobalToastHost />
      <GlobalConfirmHost />
    </>
  );
};
