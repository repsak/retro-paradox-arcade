import { hex } from './palette.js';

const MIN_SCALE = 1;
const MAX_SCALE = 4;

export class Screen {
  constructor(canvasEl, logicalWidth = 480, logicalHeight = 270) {
    this._canvas = canvasEl;
    this._logicalWidth = logicalWidth;
    this._logicalHeight = logicalHeight;
    this._scale = MIN_SCALE;
    this._ctx = canvasEl.getContext('2d');
    this._ctx.imageSmoothingEnabled = false;

    this._resizeScheduled = false;
    this._onResize = () => this._scheduleResize();
    window.addEventListener('resize', this._onResize);

    this.resize();
  }

  get ctx() {
    return this._ctx;
  }

  get width() {
    return this._logicalWidth;
  }

  get height() {
    return this._logicalHeight;
  }

  get scale() {
    return this._scale;
  }

  clear(colorIndex) {
    this._ctx.fillStyle = hex(colorIndex);
    this._ctx.fillRect(0, 0, this._logicalWidth, this._logicalHeight);
  }

  /** Клиентские координаты мыши → логические пиксели канваса. */
  toLogical(clientX, clientY) {
    const rect = this._canvas.getBoundingClientRect();
    const scaleX = this._logicalWidth / rect.width;
    const scaleY = this._logicalHeight / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  resize() {
    const container = this._canvas.parentElement;
    const containerW = container ? container.clientWidth : this._logicalWidth;
    const containerH = container ? container.clientHeight : this._logicalHeight;

    const fitScale = Math.min(
      Math.floor(containerW / this._logicalWidth),
      Math.floor(containerH / this._logicalHeight)
    );
    this._scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, fitScale || MIN_SCALE));

    const dpr = window.devicePixelRatio || 1;
    const cssW = this._logicalWidth * this._scale;
    const cssH = this._logicalHeight * this._scale;

    this._canvas.width = Math.round(cssW * dpr);
    this._canvas.height = Math.round(cssH * dpr);
    this._canvas.style.width = `${cssW}px`;
    this._canvas.style.height = `${cssH}px`;

    this._ctx.setTransform(this._scale * dpr, 0, 0, this._scale * dpr, 0, 0);
    this._ctx.imageSmoothingEnabled = false;
  }

  _scheduleResize() {
    if (this._resizeScheduled) return;
    this._resizeScheduled = true;
    requestAnimationFrame(() => {
      this._resizeScheduled = false;
      this.resize();
    });
  }

  /** Снимает внутренний resize-листенер. Обязателен к вызову из unmount() экрана. */
  destroy() {
    window.removeEventListener('resize', this._onResize);
  }
}
