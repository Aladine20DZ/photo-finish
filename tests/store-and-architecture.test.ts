/**
 * المرحلة 6 — اختبارات المخازن بعد التطهير
 * ========================================
 * كانت هذه الملف يختبر 8 مخازن Zustand؛ سبعة منها كانت ميتة في الإنتاج
 * (تُستورد حصراً عبر barrel يستهلكه هذا الاختبار فقط) وقد حُذفت في المرحلة 6.
 * تبقى هنا اختبارات:
 * 1. athleteStore — المخزن الحي الوحيد (6 مستوردين في الإنتاج).
 * 2. dispatchNetworkMessage — التكامل الحي مع معالجات رسائل الشبكة
 *    (مع حرفية القيم الافتراضية inline بدل الاعتماد على المخازن المحذوفة).
 */
import { describe, it, expect, vi } from 'vitest';
import { useAthleteStore, DEFAULT_RUNNERS } from '../src/stores/athleteStore';
import { dispatchNetworkMessage } from '../src/services/messageHandlers/messageDispatcher';
import { NetworkPeerMessage, RaceSettings } from '../src/types/race';

/** قيم افتراضية inline (كانت تُستورد من settingsStore المحذوف) */
const INLINE_DEFAULT_SETTINGS: RaceSettings = {
  distance: '100m',
  availableDistances: ['50m', '60m', '100m', '200m', '400m', '800m', '1500m', '4x100m'],
  heatNumber: 1,
  heatName: 'قائمة 1 (تصفية أولى)',
  laneCount: 4,
  finishLineXPercent: 0.35,
  finishLineColor: '#EF4444',
  finishLineWidth: 2,
  preFinishLineXPercent: 0.22,
  preFinishLineColor: '#00E5FF',
  postFinishLineXPercent: 0.52,
  postFinishLineColor: '#A855F7',
  motionThreshold: 20,
  laserBeamVisible: true,
  gunSoundType: 'official_starter_gun',
  soundVolume: 1.8,
  soundPitch: 1.0,
  stadiumAcoustics: true,
  stadiumReverbLevel: 0.65,
  stadiumAmbience: true,
  hapticFeedback: true,
  starterMode: 'auto_random',
  autoDelayDuration: 2.0,
  slitScanWidth: 2,
  windSpeed: '+1.2 m/s',
  autoStopAfterLastRunner: true,
  cameraPlacement: 'side_classic',
};

describe('athleteStore (المخزن الحي) — النقاء والثبات', () => {
  it('يسترجع العدائين الافتراضيين الأربعة', () => {
    useAthleteStore.getState().resetRunners();
    expect(useAthleteStore.getState().runners.length).toBe(4);
    expect(DEFAULT_RUNNERS.length).toBe(4);
  });

  it('performs pure immutable updates and automatically calculates ranks', () => {
    useAthleteStore.getState().resetRunners();
    const store = useAthleteStore.getState();
    const initialRunners = store.runners;
    expect(initialRunners.length).toBe(4);

    // Set finish time for lane 3: 10.15s (10150ms)
    store.setLaneFinish(3, 10150);
    // Set finish time for lane 1: 9.98s (9980ms)
    store.setLaneFinish(1, 9980);

    const updatedRunners = useAthleteStore.getState().runners;
    // Immutability: initialRunners array reference must NOT be mutated
    expect(updatedRunners).not.toBe(initialRunners);

    const runner1 = updatedRunners.find((r) => r.lane === 1);
    const runner3 = updatedRunners.find((r) => r.lane === 3);

    expect(runner1?.finishTime).toBe(9980);
    expect(runner1?.rank).toBe(1); // Fast time -> Rank 1

    expect(runner3?.finishTime).toBe(10150);
    expect(runner3?.rank).toBe(2); // Slower time -> Rank 2

    // Modifying note on lane 2
    store.updateRunner(2, { notes: 'تحذير مسار' });
    const runner2 = useAthleteStore.getState().runners.find((r) => r.lane === 2);
    expect(runner2?.notes).toBe('تحذير مسار');
  });
});

describe('dispatchNetworkMessage Integration (حي — التوجيه الفعلي للرسائل)', () => {
  it('dispatches START_GUN message with synchronized NTP calculation', () => {
    const setRaceStatus = vi.fn();
    const startLocalClock = vi.fn();
    const stopLocalClock = vi.fn();
    const handleLocalReset = vi.fn();

    const msg: NetworkPeerMessage = {
      type: 'START_GUN',
      timestamp: 1700000000000,
      senderTime: 1700000000000,
      payload: {
        startTime: 1700000000000,
        soundVolume: 1.5,
        soundPitch: 1.0,
      },
    };

    const result = dispatchNetworkMessage(msg, {
      role: 'judge',
      clockOffsetMs: -15, // 15ms clock difference
      getSettings: () => INLINE_DEFAULT_SETTINGS,
      getRunners: () => DEFAULT_RUNNERS,
      getHeats: () => [],
      getCurrentHeatIndex: () => 0,
      getRaceStatus: () => 'idle',
      getClockTimeMs: () => 0,

      setRaceStatus,
      startLocalClock,
      stopLocalClock,
      handleLocalReset,

      setRunners: vi.fn(),
      setSettings: vi.fn(),
      setHeats: vi.fn(),
      setCurrentHeatIndex: vi.fn(),
      setDispatchedHeatId: vi.fn(),
      setShowPodium: vi.fn(),
      setSharedPoolLicense: vi.fn(),
    });

    expect(result).toBe(true);
    expect(setRaceStatus).toHaveBeenCalledWith('racing');
    // Must apply clock offset (-15ms)
    expect(startLocalClock).toHaveBeenCalledWith(1700000000000 - 15);
  });

  it('dispatches LANE_FINISH message and triggers runner update', () => {
    const setRunners = vi.fn();

    const msg: NetworkPeerMessage = {
      type: 'LANE_FINISH',
      timestamp: Date.now(),
      senderTime: Date.now(),
      payload: {
        lane: 2,
        timeMs: 10450,
        rank: 1,
      },
    };

    const result = dispatchNetworkMessage(msg, {
      role: 'judge',
      clockOffsetMs: 0,
      getSettings: () => INLINE_DEFAULT_SETTINGS,
      getRunners: () => DEFAULT_RUNNERS,
      getHeats: () => [],
      getCurrentHeatIndex: () => 0,
      getRaceStatus: () => 'racing',
      getClockTimeMs: () => 10450,

      setRaceStatus: vi.fn(),
      startLocalClock: vi.fn(),
      stopLocalClock: vi.fn(),
      handleLocalReset: vi.fn(),

      setRunners,
      setSettings: vi.fn(),
      setHeats: vi.fn(),
      setCurrentHeatIndex: vi.fn(),
      setDispatchedHeatId: vi.fn(),
      setShowPodium: vi.fn(),
      setSharedPoolLicense: vi.fn(),
    });

    expect(result).toBe(true);
    expect(setRunners).toHaveBeenCalled();
  });
});
