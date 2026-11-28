/**
 * المرحلة 7 — خدمات التفاعل الاحترافي (إشعارات + حوار تأكيد حجزي)
 * ===============================================================
 * 1. toastService: طابور محدود، طرد تلقائي زمني، اشتراك/إلغاء.
 * 2. confirmService: وعد boolean، FIFO، إجابة الحوار النشط.
 * 3. GlobalDialogsHost: يعرض ما تنتجه الخدمتان (فحص واجهة أساسي عبر المضيف).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { toast } from '../src/services/toastService';
import { confirmService } from '../src/services/confirmService';

describe('المرحلة 7 — toastService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    toast.resetForTest();
  });
  afterEach(() => {
    toast.resetForTest();
    vi.useRealTimers();
  });

  it('يضيف إشعاراً بنوعه ومدته ويعلم المشتركين', () => {
    let calls = 0;
    const unsub = toast.subscribe(() => { calls++; });

    toast.success('تم النسخ');
    expect(calls).toBe(1);
    const items = toast.getItems();
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe('success');
    expect(items[0].title).toBe('تم النسخ');

    unsub();
    toast.info('بعد الإلغاء');
    expect(calls).toBe(1); // لم يزد بعد إلغاء الاشتراك
    expect(toast.getItems()).toHaveLength(2);
  });

  it('الطرد التلقائي بعد المدة الافتراضية', () => {
    toast.info('معلومة');
    expect(toast.getItems()).toHaveLength(1);
    vi.advanceTimersByTime(4100);
    expect(toast.getItems()).toHaveLength(0);
  });

  it('الأخطاء تبقى أطول (6 ثوانٍ) والمعلومات 4', () => {
    toast.error('خطأ');
    toast.info('معلومة');
    vi.advanceTimersByTime(4100);
    expect(toast.getItems()).toHaveLength(1);
    expect(toast.getItems()[0].type).toBe('error');
    vi.advanceTimersByTime(2000);
    expect(toast.getItems()).toHaveLength(0);
  });

  it('الحد الأقصى 4 إشعارات ظاهرة (الأقدم يُطرد)', () => {
    toast.info('1', undefined, 60000);
    toast.info('2', undefined, 60000);
    toast.info('3', undefined, 60000);
    toast.info('4', undefined, 60000);
    toast.info('5', undefined, 60000);
    const items = toast.getItems();
    expect(items).toHaveLength(4);
    expect(items.map(i => i.title)).not.toContain('1'); // الأقدم طُرد
  });

  it('dismiss اليدوي يوقف المؤقت ويطرد فوراً', () => {
    const id = toast.warning('تحذير', 'رسالة', 60000);
    expect(toast.getItems()).toHaveLength(1);
    toast.dismiss(id);
    expect(toast.getItems()).toHaveLength(0);
    vi.advanceTimersByTime(70000);
    expect(toast.getItems()).toHaveLength(0); // لا انفجار مؤقت ميت
  });
});

describe('المرحلة 7 — confirmService', () => {
  beforeEach(() => {
    confirmService.cancelAll();
  });
  afterEach(() => {
    confirmService.cancelAll();
  });

  it('confirm يعيد Promise يحل بـ true عند التأكيد', async () => {
    const p = confirmService.confirm({ title: 'حذف العداء', message: 'لا يمكن التراجع', danger: true });
    expect(confirmService.getActive()?.title).toBe('حذف العداء');
    confirmService.answer(true);
    await expect(p).resolves.toBe(true);
    expect(confirmService.getActive()).toBeNull();
  });

  it('يعل بـ false عند الإلغاء', async () => {
    const p = confirmService.confirm({ title: 'تصفير الإحصائيات' });
    confirmService.answer(false);
    await expect(p).resolves.toBe(false);
  });

  it('الطلبات تُصفّى FIFO — الإجابة تحل الأقدم أولاً', async () => {
    const p1 = confirmService.confirm({ title: 'أول' });
    const p2 = confirmService.confirm({ title: 'ثانٍ' });
    expect(confirmService.getActive()?.title).toBe('أول');

    confirmService.answer(true); // يأكد الأول
    await expect(p1).resolves.toBe(true);
    expect(confirmService.getActive()?.title).toBe('ثانٍ');

    confirmService.answer(false);
    await expect(p2).resolves.toBe(false);
  });

  it('answer بلا طلب معلق لا ينفجر', () => {
    expect(() => confirmService.answer(true)).not.toThrow();
  });
});
