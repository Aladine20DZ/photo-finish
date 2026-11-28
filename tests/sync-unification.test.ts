/**
 * المرحلة 4 — توحيد المزامنة (Sync Unification)
 * ==============================================
 * المعيار: «لا يوجد طابور شبحي — لا شيء يُعلَّم متزامناً قبل إقرار دفتر الخادم».
 * 1. crdtSyncEngine الميت محذوف ولا يبقى أي إشارة إليه.
 * 2. محاولات الميدان (FIELD_RESULT_SYNC) تسير عبر الطابور الموحد الدائم
 *    وتُحذف فقط عند الإقرار الخادمي (قبول أو تكرار).
 * 3. طابور localStorage القديم يُرحَّل صامتاً إلى الطابور الموحد دون فقدان.
 * 4. أحداث المرور تُعلَّم متزامنة فقط بعد إقرار الخادم للرسالة الحاملة لها.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { syncQueueService, SYNC_WORTHY_TYPES } from '../src/services/syncQueueService';
import {
  smartJudgeWorkspaceService,
  FIELD_RESULT_SYNC_TYPE,
  OfflineAttemptQueueItem,
} from '../src/services/smartJudgeWorkspaceService';
import { passageSyncEngine } from '../src/services/passageSyncEngine';
import { checkpointStorage } from '../src/services/checkpointStorage';
import type { PassageEvent } from '../src/types/athletics';

const CRDT_ENGINE_PATH = resolve(__dirname, '../src/services/crdtSyncEngine.ts');

// ═══ بيئة localStorage دنيا للعقدة (نمط باقي الاختبارات) ═══
const memStore = new Map<string, string>();
const localStorageStub = {
  getItem: (k: string) => (memStore.has(k) ? (memStore.get(k) as string) : null),
  setItem: (k: string, v: string) => { memStore.set(k, String(v)); },
  removeItem: (k: string) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
  key: (i: number) => Array.from(memStore.keys())[i] ?? null,
  get length() { return memStore.size; },
};

function makePassage(id: string, bib: number): PassageEvent {
  return {
    id,
    competitionId: 'comp_stage4',
    checkpointId: 'cp_stage4_1',
    bibNumber: bib,
    lapNumber: 1,
    timestamp: Date.now(),
    source: 'quick_button',
    syncStatus: 'pending',
  } as unknown as PassageEvent;
}

describe('Stage 4 — الرمز الميت crdtSyncEngine محذوف بالكامل', () => {
  it('لم يبقَ ملف crdtSyncEngine.ts في الشجرة', () => {
    expect(existsSync(CRDT_ENGINE_PATH)).toBe(false);
  });

  it('لا يوجد أي استيراد متبقٍ لمحرك CRDT في شجرة الإنتاج src/', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      let entries: string[] = [];
      try { entries = require('node:fs').readdirSync(dir); } catch { return; }
      for (const e of entries) {
        const p = resolve(dir, e);
        let st: any = null;
        try { st = require('node:fs').statSync(p); } catch { continue; }
        if (st.isDirectory()) walk(p);
        else if (/\.(ts|tsx|js)$/.test(e)) {
          const content = readFileSync(p, 'utf8');
          if (/crdtSyncEngine|CrdtSyncEngine/.test(content)) hits.push(p);
        }
      }
    };
    walk(resolve(__dirname, '../src'));
    expect(hits).toEqual([]);
  });
});

describe('Stage 4 — الطابور الموحد: الإقرار الخادمي (onBatchAcked + pendingByType)', () => {
  let ackedBatches: string[][] = [];
  let unsubAck: (() => void) | null = null;

  beforeEach(() => {
    syncQueueService.resetForTest();
    syncQueueService.transportOverride = null;
    syncQueueService.replayOverride = null;
    ackedBatches = [];
    unsubAck = syncQueueService.onBatchAcked((ids) => ackedBatches.push([...ids]));
  });

  afterEach(() => {
    if (unsubAck) { unsubAck(); unsubAck = null; }
    syncQueueService.transportOverride = null;
    syncQueueService.replayOverride = null;
    syncQueueService.resetForTest();
  });

  it('FIELD_RESULT_SYNC نوع رسمي يستحق التخزين الدائم', () => {
    expect(SYNC_WORTHY_TYPES.has(FIELD_RESULT_SYNC_TYPE)).toBe(true);
  });

  it('pendingByType يحسب عناصر النوع المحدد فقط', () => {
    syncQueueService.enqueue({ _msgId: 'fr-1', type: FIELD_RESULT_SYNC_TYPE, payload: { a: 1 } });
    syncQueueService.enqueue({ _msgId: 'fr-2', type: FIELD_RESULT_SYNC_TYPE, payload: { a: 2 } });
    syncQueueService.enqueue({ _msgId: 'race-1', type: 'LANE_FINISH', payload: { lane: 1 } });

    expect(syncQueueService.pendingByType(FIELD_RESULT_SYNC_TYPE)).toBe(2);
    expect(syncQueueService.pendingByType('LANE_FINISH')).toBe(1);
    expect(syncQueueService.pendingCount).toBe(3);
  });

  it('التدفق يرسل فعلاً ويحذف عند الإقرار ويطلق onBatchAcked بالمعرّفات', async () => {
    syncQueueService.enqueue({ _msgId: 'fr-ack-1', type: FIELD_RESULT_SYNC_TYPE, payload: { a: 1 } });
    syncQueueService.enqueue({ _msgId: 'fr-ack-2', type: FIELD_RESULT_SYNC_TYPE, payload: { a: 2 } });

    const sentBatches: any[][] = [];
    syncQueueService.transportOverride = async (batch) => {
      sentBatches.push(batch.map(b => b.id));
      return { ok: true, accepted: batch.map(b => b.id), duplicates: [], latestSeq: batch.length };
    };

    const res = await syncQueueService.flush(true);
    expect(res.ok).toBe(true);
    expect(res.accepted).toBe(2);
    expect(syncQueueService.pendingByType(FIELD_RESULT_SYNC_TYPE)).toBe(0);
    expect(sentBatches[0]).toEqual(['fr-ack-1', 'fr-ack-2']);
    expect(ackedBatches[0]).toEqual(['fr-ack-1', 'fr-ack-2']);
  });

  it('فشل النقل يُبقي العناصر معلّقة (صفر فقدان) — لا تعليم صامت', async () => {
    syncQueueService.enqueue({ _msgId: 'fr-fail', type: FIELD_RESULT_SYNC_TYPE, payload: {} });
    syncQueueService.transportOverride = async () => ({ ok: false, accepted: [], duplicates: [], error: 'network down' });

    const res = await syncQueueService.flush(true);
    expect(res.ok).toBe(false);
    expect(syncQueueService.pendingByType(FIELD_RESULT_SYNC_TYPE)).toBe(1);
    expect(ackedBatches.length).toBe(0);
  });
});

describe('Stage 4 — طابور محاولات الميدان الموحد (smartJudgeWorkspaceService)', () => {
  let savedLocalStorage: any;
  beforeEach(() => {
    syncQueueService.resetForTest();
    syncQueueService.transportOverride = null;
    syncQueueService.replayOverride = null;
    memStore.clear();
    savedLocalStorage = (globalThis as any).localStorage;
    (globalThis as any).localStorage = localStorageStub;
  });

  afterEach(() => {
    (globalThis as any).localStorage = savedLocalStorage;
    syncQueueService.transportOverride = null;
    syncQueueService.replayOverride = null;
    syncQueueService.resetForTest();
  });

  it('ترحيل طابور localStorage الشبحي القديم إلى الطابور الموحد دون فقدان', () => {
    const legacyItem: OfflineAttemptQueueItem = {
      id: 'legacy_1',
      assignmentId: 'asg_1',
      disciplineId: 'disc_long_jump',
      competitionId: 'comp_legacy',
      athleteId: 'ath_1',
      type: 'distance_attempt',
      payload: { attemptNumber: 1, resultType: 'valid', measurementMeters: 6.11 },
      timestamp: 1730000000000,
      synced: false, // عنصر «متزامن» كاذباً — كان سيفقد بلا ترحيل
    };
    memStore.set('pfp_judge_offline_queue_v1', JSON.stringify([legacyItem]));

    smartJudgeWorkspaceService.migrateLegacyQueue(true);

    expect(syncQueueService.pendingByType(FIELD_RESULT_SYNC_TYPE)).toBe(1);
    expect(memStore.has('pfp_judge_offline_queue_v1')).toBe(false);

    const queued = syncQueueService.getStats();
    expect(queued.pending).toBe(1);
  });

  it('ترحيل يتجاهل العناصر المُزامنة فعلاً ولا يكرر الاستدعاء', () => {
    const syncedItem: OfflineAttemptQueueItem = {
      id: 'legacy_synced',
      assignmentId: 'asg_1',
      disciplineId: 'disc_long_jump',
      competitionId: 'comp_legacy',
      athleteId: 'ath_1',
      type: 'vertical_trial',
      payload: { heightMeters: 1.8, cleared: true },
      timestamp: 1730000000000,
      synced: true,
    };
    memStore.set('pfp_judge_offline_queue_v1', JSON.stringify([syncedItem]));

    smartJudgeWorkspaceService.migrateLegacyQueue(true);
    expect(syncQueueService.pendingByType(FIELD_RESULT_SYNC_TYPE)).toBe(0);

    // استدعاء عادي (بلا force) بعد حارس الإقلاع: لا ترحيل مكرر حتى لو تغيّر المخزن
    memStore.set('pfp_judge_offline_queue_v1', JSON.stringify([syncedItem, {
      ...syncedItem, id: 'legacy_2', synced: false,
    }]));
    smartJudgeWorkspaceService.migrateLegacyQueue();
    expect(syncQueueService.pendingByType(FIELD_RESULT_SYNC_TYPE)).toBe(0);
    expect(memStore.has('pfp_judge_offline_queue_v1')).toBe(true); // لم يُمس لأن الحارس منع التنفيذ
  });

  it('flushOfflineQueue يرجع syncedCount من الإقرار الخادمي الفعلي', async () => {
    memStore.clear();
    const legacyUnsynced: OfflineAttemptQueueItem = {
      id: 'flush_case',
      assignmentId: 'asg_2',
      disciplineId: 'disc_shot_put',
      competitionId: 'comp_flush',
      athleteId: 'ath_2',
      type: 'distance_attempt',
      payload: { attemptNumber: 2, resultType: 'foul' },
      timestamp: 1730000000001,
      synced: false,
    };
    memStore.set('pfp_judge_offline_queue_v1', JSON.stringify([legacyUnsynced]));
    smartJudgeWorkspaceService.migrateLegacyQueue(true);
    expect(smartJudgeWorkspaceService.getPendingQueueCount()).toBe(1);

    syncQueueService.transportOverride = async (batch) => ({
      ok: true,
      accepted: batch.map(b => b.id),
      duplicates: [],
      latestSeq: batch.length,
    });

    const res = await smartJudgeWorkspaceService.flushOfflineQueue();
    expect(res.syncedCount).toBe(1);
    expect(smartJudgeWorkspaceService.getPendingQueueCount()).toBe(0);
  });

  it('flushOfflineQueue عند انقطاع الشبكة يعيد 0 ويُبقي الرصيد معلّقاً', async () => {
    memStore.clear();
    const item: OfflineAttemptQueueItem = {
      id: 'flush_offline_case',
      assignmentId: 'asg_3',
      disciplineId: 'disc_high_jump',
      competitionId: 'comp_offline',
      athleteId: 'ath_3',
      type: 'vertical_trial',
      payload: { heightMeters: 1.75, cleared: false },
      timestamp: 1730000000002,
      synced: false,
    };
    memStore.set('pfp_judge_offline_queue_v1', JSON.stringify([item]));
    smartJudgeWorkspaceService.migrateLegacyQueue(true);

    syncQueueService.transportOverride = async () => ({ ok: false, accepted: [], duplicates: [], error: 'offline' });

    const res = await smartJudgeWorkspaceService.flushOfflineQueue();
    expect(res.syncedCount).toBe(0);
    expect(smartJudgeWorkspaceService.getPendingQueueCount()).toBe(1);
  });
});

describe('Stage 4 — أحداث المرور: لا تعليم «متزامن» إلا بإقرار الخادم', () => {
  beforeEach(() => {
    syncQueueService.resetForTest();
    syncQueueService.transportOverride = null;
    syncQueueService.replayOverride = null;
  });

  afterEach(() => {
    passageSyncEngine.detachNetworkForTest?.();
    syncQueueService.transportOverride = null;
    syncQueueService.replayOverride = null;
    syncQueueService.resetForTest();
  });

  it('البث يولّد _msgId ويبقى الحدث معلّقاً حتى الإقرار ثم يُعلَّم متزامناً', async () => {
    const event = makePassage('stage4_pass_1', 42);
    await checkpointStorage.recordPassage(event);

    let pendingBefore = await checkpointStorage.getPendingSyncQueue();
    expect(pendingBefore.length).toBe(1);

    // ناقل واقعي يحاكي networkService.sendMessage: يولّد _msgId ويسجل في الطابور الموحد
    let msgCounter = 0;
    passageSyncEngine.attachNetwork((msg: any) => {
      msgCounter++;
      msg._msgId = `PASS-MOCK-${msgCounter}`;
      syncQueueService.enqueue(msg); // نفس ما يفعله sendMessage لأنواع SYNC_WORTHY
    });

    const broadcast = await passageSyncEngine.flushPendingQueue();
    expect(broadcast).toBe(1);
    expect(msgCounter).toBe(1);

    // البث وحده لا يُعلّم متزامناً — ما زال معلّقاً
    let pendingAfterBroadcast = await checkpointStorage.getPendingSyncQueue();
    expect(pendingAfterBroadcast.length).toBe(1);

    // الخادم يقر: القبول في دفتر الخادم عبر الطابور الموحد
    syncQueueService.transportOverride = async (batch) => ({
      ok: true,
      accepted: batch.map(b => b.id),
      duplicates: [],
      latestSeq: batch.length,
    });
    const res = await syncQueueService.flush(true);
    expect(res.accepted).toBe(1);

    // منح فترة قصيرة لمعالجة الإقرار غير المتزامن
    await new Promise(r => setTimeout(r, 60));
    pendingAfterBroadcast = await checkpointStorage.getPendingSyncQueue();
    expect(pendingAfterBroadcast.length).toBe(0);
  });

  it('ناقل بدائي بلا _msgId (بيئات اختبار) يحافظ على السلوك القديم دون علق', async () => {
    const event = makePassage('stage4_pass_2', 43);
    await checkpointStorage.recordPassage(event);

    passageSyncEngine.attachNetwork((msg: any) => {
      // ناقل لا يولّد _msgId ولا يسجل في الطابور — يطابق محاكيات الاختبارات القديمة
      void msg;
    });

    const broadcast = await passageSyncEngine.flushPendingQueue();
    expect(broadcast).toBe(1);
    const pending = await checkpointStorage.getPendingSyncQueue();
    expect(pending.length).toBe(0); // تعليم فوري كما كان — لا علق للأبد
  });
});
