import { describe, it, expect } from './runner.js';
import { runDuel, buildDuelSchedule } from '../src/prisoners/duel.js';
import { runSingle } from '../src/prisoners/simulation.js';

describe('prisoners/duel: runDuel — общая перестановка', () => {
  it('traceA.permutation поэлементно равна traceB.permutation', () => {
    const { traceA, traceB } = runDuel({
      n: 50, k: 25, strategyIdA: 'random-naive', strategyIdB: 'cycle-following', seed: 'duel-1',
    });
    expect(traceA.permutation.length).toBe(traceB.permutation.length);
    for (let i = 0; i < traceA.permutation.length; i++) {
      expect(traceA.permutation[i]).toBe(traceB.permutation[i]);
    }
  });

  it('обе стратегии видят ту же перестановку, что вернул runDuel', () => {
    const { traceA, permutation } = runDuel({
      n: 30, k: 15, strategyIdA: 'cycle-following', strategyIdB: 'cycle-reverse', seed: 'duel-2',
    });
    for (let i = 0; i < permutation.length; i++) {
      expect(traceA.permutation[i]).toBe(permutation[i]);
    }
  });

  it('стратегии получают независимую случайность: результат random-naive не совпадает детерминированно между A и B при одинаковой стратегии', () => {
    const { traceA, traceB } = runDuel({
      n: 40, k: 20, strategyIdA: 'random-naive', strategyIdB: 'random-naive', seed: 'duel-3',
    });
    // Перестановка общая, но собственная случайность стратегий разная —
    // наборы открытых коробок первого заключённого не обязаны совпасть.
    const firstOpenA = traceA.steps.find((s) => s.type === 'open' && s.prisoner === 0);
    const firstOpenB = traceB.steps.find((s) => s.type === 'open' && s.prisoner === 0);
    expect(firstOpenA.box === firstOpenB.box).toBe(false);
  });

  it('runDuel с одной и той же стратегией и seed воспроизводим (детерминизм)', () => {
    const run1 = runDuel({ n: 20, k: 10, strategyIdA: 'cycle-following', strategyIdB: 'random-naive', seed: 'duel-det' });
    const run2 = runDuel({ n: 20, k: 10, strategyIdA: 'cycle-following', strategyIdB: 'random-naive', seed: 'duel-det' });
    expect(run1.traceA.allSurvived).toBe(run2.traceA.allSurvived);
    expect(run1.traceB.survivorCount).toBe(run2.traceB.survivorCount);
    for (let i = 0; i < run1.permutation.length; i++) {
      expect(run1.permutation[i]).toBe(run2.permutation[i]);
    }
  });

  it('runSingle(config) не меняет поведение после рефакторинга (регрессия STAGE_08)', () => {
    const trace = runSingle({ n: 20, k: 10, strategyId: 'cycle-following', seed: 'regress-1' });
    expect(trace.steps[0].type).toBe('enter');
    expect(trace.permutation.length).toBe(20);
  });
});

describe('prisoners/duel: buildDuelSchedule — барьеры по заключённому', () => {
  it('обе панели проходят одно и то же число барьеров (по числу заключённых) при отсутствии провалов', () => {
    const { traceA, traceB } = runDuel({
      n: 20, k: 20, strategyIdA: 'cycle-following', strategyIdB: 'cycle-reverse', seed: 'sched-1',
    });
    // k=n ⟹ обе циклические стратегии переживают всех заключённых (провалов нет).
    expect(traceA.allSurvived).toBe(true);
    expect(traceB.allSurvived).toBe(true);

    const ticks = buildDuelSchedule(traceA, traceB);
    const lastTick = ticks[ticks.length - 1];
    expect(lastTick.a.type).toBe('end');
    expect(lastTick.b.type).toBe('end');
  });

  it('провал одной панели замораживает её раньше конца общего расписания', () => {
    const { traceA, traceB } = runDuel({
      n: 100, k: 1, strategyIdA: 'random-naive', strategyIdB: 'cycle-following', seed: 'sched-2',
    });
    // k=1 почти наверняка проваливает случайную стратегию на каком-то заключённом.
    expect(traceA.allSurvived).toBe(false);

    const ticks = buildDuelSchedule(traceA, traceB);
    const firstFailIdx = ticks.findIndex((t) => t.a?.type === 'fail');
    expect(firstFailIdx >= 0).toBe(true);
    // После fail панель A больше не получает шагов.
    for (let i = firstFailIdx + 1; i < ticks.length; i++) {
      expect(ticks[i].a).toBe(null);
    }
  });

  it('замороженная панель не получает финальный end-тик', () => {
    const { traceA, traceB } = runDuel({
      n: 100, k: 1, strategyIdA: 'random-naive', strategyIdB: 'cycle-following', seed: 'sched-3',
    });
    expect(traceA.allSurvived).toBe(false);
    const ticks = buildDuelSchedule(traceA, traceB);
    const lastTick = ticks[ticks.length - 1];
    expect(lastTick.a).toBe(null);
  });

  it('внутри одного заключённого длина барьера равна максимуму из двух блоков', () => {
    const { traceA, traceB } = runDuel({
      n: 10, k: 10, strategyIdA: 'random-naive', strategyIdB: 'cycle-following', seed: 'sched-4',
    });
    const ticks = buildDuelSchedule(traceA, traceB);
    // Число тиков не меньше самой длинной из двух трасс минус 'end' шаги.
    const stepsA = traceA.steps.filter((s) => s.type !== 'end').length;
    const stepsB = traceB.steps.filter((s) => s.type !== 'end').length;
    expect(ticks.length - 1 >= Math.max(stepsA, stepsB)).toBe(true);
  });
});
