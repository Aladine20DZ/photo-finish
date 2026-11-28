/**
 * PHOTO FINISH PRO AI — Imperative Confirm Dialog Service (Stage 7)
 * =================================================================
 * بديل موحد عن window.confirm() المتصفح — سياسة المشروع: لا نوافذ أصلية
 * متصفحاً (مظهر غير احترافي وغير قابل للتحكم RTL/ثيم/لوحة مفاتيح).
 * أي مكوّن يستطيع طلب تأكيد حجزي (Promise<boolean>) — المضيف العام
 * (GlobalDialogsHost) يعرض حواراً داخل التطبيق (role="alertdialog"،
 * Enter=تأكيد، Esc=إلغاء، تركيز تلقائي).
 *
 * الطلبات تُصفّى بالترتيب (FIFO): حوار واحد نشط في كل لحظة.
 */

export interface ConfirmRequest {
  title: string;
  message?: string;
  /** true = حوار خطر (أزرار حمراء، يحتاج تأكيداً واعياً) */
  danger?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
}

interface PendingRequest extends ConfirmRequest {
  id: string;
  resolve: (ok: boolean) => void;
}

class ConfirmService {
  private queue: PendingRequest[] = [];
  private listeners = new Set<() => void>();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public getActive(): PendingRequest | null {
    return this.queue[0] || null;
  }

  /** طلب تأكيد حجزي — يُحل بـ true عند التأكيد و false عند الإلغاء */
  public confirm(request: ConfirmRequest): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const pending: PendingRequest = {
        ...request,
        id: `cnf_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`,
        resolve,
      };
      this.queue.push(pending);
      this.notify();
    });
  }

  /** إجابة الحوار النشط (من المضيف) */
  public answer(ok: boolean): void {
    const active = this.queue.shift();
    if (!active) return;
    try {
      active.resolve(ok);
    } catch { /* */ }
    this.notify();
  }

  /** إلغاء كل الطلبات المعلقة (للاختبارات وإعادة الضبط) */
  public cancelAll(): void {
    while (this.queue.length) {
      const pending = this.queue.shift()!;
      try { pending.resolve(false); } catch { /* */ }
    }
    this.notify();
  }

  private notify(): void {
    this.listeners.forEach(fn => {
      try { fn(); } catch { /* */ }
    });
  }
}

export const confirmService = new ConfirmService();
