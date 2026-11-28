/**
 * PHOTO FINISH PRO AI — Imperative Toast Service (Stage 7)
 * ========================================================
 * بديل موحد عن alert() المتصفح: إشعارات مؤقتة أنيقة بالكامل داخل التطبيق.
 * أي مكوّن/خدمة يستطيع إطلاق إشعار دون تمرير props — المضيف العام
 * (GlobalDialogsHost) مشترك مرة واحدة في AppRoot ويعرضها عبر
 * ToastContainer من نظام التصميم.
 *
 * القواعد:
 * - أربعة إشعارات كحد أقصى على الشاشة (الأقدم يُطرد تلقائياً).
 * - الطرد التلقائي بعد المدة الافتراضية (4 ثوانٍ للمعلومات، 6 للأخطاء).
 * - لا يستخدم window — آمن في بيئة الاختبارات.
 */

import type { ToastItem, ToastType } from '../components/design-system/Toast';

const MAX_VISIBLE = 4;
const DEFAULT_DURATION: Record<ToastType, number> = {
  info: 4000,
  success: 3500,
  warning: 5000,
  error: 6000,
};

class ToastService {
  private items: ToastItem[] = [];
  private listeners = new Set<() => void>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public getItems(): ToastItem[] {
    return [...this.items];
  }

  public show(type: ToastType, title: string, message?: string, durationMs?: number): string {
    const id = `tst_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;
    const duration = durationMs ?? DEFAULT_DURATION[type];
    const item: ToastItem = { id, type, title, message, duration };
    this.items = [item, ...this.items].slice(0, MAX_VISIBLE);
    this.notify();

    if (duration > 0) {
      const timer = setTimeout(() => this.dismiss(id), duration);
      this.timers.set(id, timer);
    }
    return id;
  }

  public success(title: string, message?: string, durationMs?: number): string {
    return this.show('success', title, message, durationMs);
  }

  public error(title: string, message?: string, durationMs?: number): string {
    return this.show('error', title, message, durationMs);
  }

  public warning(title: string, message?: string, durationMs?: number): string {
    return this.show('warning', title, message, durationMs);
  }

  public info(title: string, message?: string, durationMs?: number): string {
    return this.show('info', title, message, durationMs);
  }

  public dismiss(id: string): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    const before = this.items.length;
    this.items = this.items.filter(t => t.id !== id);
    if (this.items.length !== before) this.notify();
  }

  public dismissAll(): void {
    this.timers.forEach(t => clearTimeout(t));
    this.timers.clear();
    this.items = [];
    this.notify();
  }

  /** تصفير للاختبارات */
  public resetForTest(): void {
    this.dismissAll();
  }

  private notify(): void {
    this.listeners.forEach(fn => {
      try { fn(); } catch { /* */ }
    });
  }
}

export const toast = new ToastService();
