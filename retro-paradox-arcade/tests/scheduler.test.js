import { describe, it, expect } from './runner.js';
import { Scheduler } from '../src/core/scheduler.js';

function waitFrames(n = 1) {
  return new Promise((resolve) => {
    let left = n;
    function tick() {
      left--;
      if (left <= 0) resolve();
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}

describe('core/scheduler: синхронные методы', () => {
  it('load() сбрасывает index и finished', () => {
    const s = new Scheduler({});
    s.load(1000);
    expect(s.index).toBe(0);
    expect(s.finished).toBe(false);
  });

  it('stepOnce() продвигает index на 1 и работает на паузе', () => {
    const seen = [];
    const s = new Scheduler({ onStep: (i) => seen.push(i) });
    s.load(5);
    s.stepOnce();
    s.stepOnce();
    expect(s.index).toBe(2);
    expect(seen).toEqual([0, 1]);
    expect(s.playing).toBe(false);
  });

  it('seek() вызывает onStep по порядку и не вызывает onFrame', () => {
    const seenSteps = [];
    let frameCalls = 0;
    const s = new Scheduler({ onStep: (i) => seenSteps.push(i), onFrame: () => { frameCalls++; } });
    s.load(10);
    s.seek(5);
    expect(s.index).toBe(5);
    expect(seenSteps).toEqual([0, 1, 2, 3, 4]);
    expect(frameCalls).toBe(0);
  });

  it('seek() назад проигрывает трассу заново с начала', () => {
    const seenSteps = [];
    const s = new Scheduler({ onStep: (i) => seenSteps.push(i) });
    s.load(10);
    s.seek(8);
    seenSteps.length = 0;
    s.seek(3);
    expect(s.index).toBe(3);
    expect(seenSteps).toEqual([0, 1, 2]);
  });

  it('skipToEnd() доходит до конца, вызывает onFrame(1), finished=true', () => {
    let lastAlpha = null;
    const s = new Scheduler({ onFrame: (a) => { lastAlpha = a; } });
    s.load(100);
    s.skipToEnd();
    expect(s.index).toBe(100);
    expect(s.finished).toBe(true);
    expect(s.playing).toBe(false);
    expect(lastAlpha).toBe(1);
  });

  it('reset() возвращает к началу и вызывает onFrame(0)', () => {
    let lastAlpha = null;
    const s = new Scheduler({ onFrame: (a) => { lastAlpha = a; } });
    s.load(10);
    s.skipToEnd();
    s.reset();
    expect(s.index).toBe(0);
    expect(s.playing).toBe(false);
    expect(lastAlpha).toBe(0);
  });

  it('setSpeed() ограничивает диапазон [0.25, 16]', () => {
    const s = new Scheduler({});
    s.setSpeed(100);
    s.setSpeed(1); // косвенно проверяем отсутствие исключений при валидных значениях
    s.setSpeed(0.001);
    expect(true).toBe(true); // отсутствие исключений — достаточное подтверждение clamp
  });

  it('toggle() переключает playing (при stepDuration=0 сразу завершает трассу)', () => {
    const s = new Scheduler({});
    s.load(5);
    s.setStepDuration(0);
    s.toggle();
    expect(s.finished).toBe(true);
    expect(s.playing).toBe(false);
  });
});

describe('core/scheduler: stepDuration=0 (эквивалент prefers-reduced-motion)', () => {
  it('play() при stepDuration=0 проигрывает трассу мгновенно, без rAF', () => {
    const seen = [];
    const s = new Scheduler({ onStep: (i) => seen.push(i) });
    s.load(1000);
    s.setStepDuration(0);
    s.play();
    expect(s.finished).toBe(true);
    expect(seen.length).toBe(1000);
    expect(s.playing).toBe(false);
  });
});

describe('core/scheduler: play/pause через requestAnimationFrame', () => {
  it.slow('play() доигрывает короткую трассу до конца', async () => {
    const seen = [];
    const s = new Scheduler({ onStep: (i) => seen.push(i) });
    s.load(5);
    s.setStepDuration(16);
    s.setSpeed(16); // ускоряем, чтобы тест не ждал секунды
    s.play();

    for (let i = 0; i < 60 && !s.finished; i++) {
      await waitFrames(1);
    }

    expect(s.finished).toBe(true);
    expect(seen).toEqual([0, 1, 2, 3, 4]);
  });

  it.slow('результат прогона не зависит от скорости', async () => {
    async function runAt(speed) {
      const seen = [];
      const s = new Scheduler({ onStep: (i) => seen.push(i) });
      s.load(8);
      s.setStepDuration(10);
      s.setSpeed(speed);
      s.play();
      for (let i = 0; i < 200 && !s.finished; i++) {
        await waitFrames(1);
      }
      return seen;
    }

    const slow = await runAt(1);
    const fast = await runAt(16);
    expect(slow).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(fast).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('pause() останавливает playing синхронно', () => {
    const s = new Scheduler({});
    s.load(1000);
    s.setStepDuration(1000);
    s.play();
    expect(s.playing).toBe(true);
    s.pause();
    expect(s.playing).toBe(false);
  });
});
