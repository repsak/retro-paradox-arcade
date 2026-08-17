import { Screen } from '../gfx/screen.js';
import { text } from '../gfx/draw.js';
import { C } from '../gfx/palette.js';

/**
 * Фабрика экрана-заглушки: реализует ScreenModule и рисует «СКОРО» + название
 * будущего экрана. Используется для screens/*, пока их реальная реализация
 * не появилась (STAGE_06+).
 * @param {{id: string, titleKey: string}} opts
 */
export function createStubScreen({ id, titleKey }) {
  let screen = null;
  let canvas = null;
  let ctxRef = null;

  function draw() {
    if (!screen) return;
    screen.clear(C.BG_DARK);
    const t = ctxRef?.i18n?.t.bind(ctxRef.i18n) || ((k) => k);
    text(screen.ctx, t(titleKey), screen.width / 2, screen.height / 2 - 16, {
      size: 'normal', color: C.GRAY_LIGHT, align: 'center',
    });
    text(screen.ctx, t('common.soon'), screen.width / 2, screen.height / 2 + 4, {
      size: 'big', color: C.YELLOW, align: 'center',
    });
  }

  return {
    id,
    mount(container, ctx) {
      ctxRef = ctx;
      canvas = document.createElement('canvas');
      container.appendChild(canvas);
      screen = new Screen(canvas, 480, 270);
      draw();
    },
    unmount() {
      screen?.destroy();
      canvas?.remove();
      screen = null;
      canvas = null;
      ctxRef = null;
    },
    onResize() {
      screen?.resize();
      draw();
    },
    onLangChange() {
      draw();
    },
  };
}
