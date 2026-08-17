// BROWSER-ONLY: requestAnimationFrame и matchMedia, не исполняется в Web Worker.

const MAX_STEPS_PER_FRAME = 2000;
const MAX_DT_MS = 100;

export class Scheduler {
  constructor({ onStep, onFrame } = {}) {
    this._onStep = onStep || (() => {});
    this._onFrame = onFrame || (() => {});

    this._totalSteps = 0;
    this._index = 0;
    this._playing = false;
    this._speed = 1;
    this._stepDuration = 180;
    this._accumulator = 0;
    this._lastTime = null;
    this._rafId = null;

    this._reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  }

  get index() {
    return this._index;
  }

  get playing() {
    return this._playing;
  }

  get finished() {
    return this._index >= this._totalSteps;
  }

  load(totalSteps) {
    this._cancelLoop();
    this._totalSteps = Math.max(0, totalSteps);
    this._index = 0;
    this._accumulator = 0;
    this._playing = false;
    this._lastTime = null;
  }

  play() {
    if (this.finished) return;
    if (this._reducedMotion || this._stepDuration === 0) {
      this._runInstant();
      return;
    }
    if (this._playing) return;
    this._playing = true;
    this._lastTime = null;
    this._scheduleLoop();
  }

  pause() {
    this._playing = false;
    this._cancelLoop();
  }

  toggle() {
    if (this._playing) this.pause();
    else this.play();
  }

  /** Ровно один шаг; работает и на паузе. */
  stepOnce() {
    if (this.finished) return;
    this._advance(1);
    this._onFrame(0);
  }

  /** Перемотка: шаги проигрываются без анимации, onFrame не вызывается. */
  seek(index) {
    const target = Math.max(0, Math.min(index, this._totalSteps));
    if (target < this._index) {
      this._index = 0;
    }
    this._advance(target - this._index);
    this._accumulator = 0;
  }

  skipToEnd() {
    const wasPlaying = this._playing;
    this.seek(this._totalSteps);
    if (wasPlaying) this.pause();
    this._onFrame(1);
  }

  reset() {
    this.pause();
    this._index = 0;
    this._accumulator = 0;
    this._onFrame(0);
  }

  setSpeed(multiplier) {
    this._speed = Math.max(0.25, Math.min(16, multiplier));
  }

  setStepDuration(ms) {
    this._stepDuration = Math.max(0, ms);
  }

  _advance(count) {
    const limit = Math.min(count, this._totalSteps - this._index);
    for (let i = 0; i < limit; i++) {
      this._onStep(this._index);
      this._index++;
    }
  }

  _runInstant() {
    this._advance(this._totalSteps - this._index);
    this._playing = false;
    this._onFrame(1);
  }

  _scheduleLoop() {
    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  _cancelLoop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _loop(time) {
    if (!this._playing) return;
    if (this._lastTime === null) this._lastTime = time;

    const dt = Math.min(time - this._lastTime, MAX_DT_MS);
    this._lastTime = time;
    this._accumulator += dt * this._speed;

    let steps = 0;
    while (
      this._accumulator >= this._stepDuration
      && this._index < this._totalSteps
      && steps < MAX_STEPS_PER_FRAME
    ) {
      this._onStep(this._index);
      this._index++;
      this._accumulator -= this._stepDuration;
      steps++;
    }

    if (this._index >= this._totalSteps) {
      this._playing = false;
      this._cancelLoop();
      this._onFrame(1);
      return;
    }

    const alpha = this._stepDuration > 0 ? this._accumulator / this._stepDuration : 0;
    this._onFrame(alpha);
    this._scheduleLoop();
  }
}
