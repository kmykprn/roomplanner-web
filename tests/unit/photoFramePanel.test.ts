import { describe, expect, it, vi } from 'vitest';
import { createPhotoFramePanel } from '@/components/photo/photoFramePanel';

/**
 * 拡大・縮小の画面（components/photo/photoFramePanel.ts）。
 * 編集画面から言われたとおりに表示を変えるだけで、背景の状態も見え方も自分では見ない
 */

function setup() {
  const handlers = {
    onBack: vi.fn(),
    onDone: vi.fn(),
    onReset: vi.fn(),
    onSliderInput: vi.fn(),
    oneScalePosition: vi.fn(() => 230),
  };
  const panel = createPhotoFramePanel(handlers);
  document.body.append(panel.element);
  const element = panel.element;
  const slider = element.querySelector<HTMLInputElement>('input[type="range"]')!;
  const button = (name: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((item) => item.textContent === name || item.getAttribute('aria-label') === name)!;
  return { panel, handlers, element, slider, button };
}

describe('拡大・縮小の画面', () => {
  it('作った直後は隠れている', () => {
    const { element } = setup();
    expect(element.hidden).toBe(true);
  });

  it('「出して」と命じると表示され、「隠して」と命じると消える', () => {
    const { panel, element } = setup();
    panel.show();
    expect(element.hidden).toBe(false);
    panel.hide();
    expect(element.hidden).toBe(true);
  });

  it('見出しが「拡大・縮小」で、説明文とバーと「初期値に戻す」が並ぶ', () => {
    const { element, slider, button } = setup();
    expect(element.querySelector('.edit__title')!.textContent).toBe('拡大・縮小');
    expect(element.querySelector('.sub__text')!.textContent).toBe(
      '背景を拡大・縮小するには、下のバーを操作するか、画面上を 2 本指で操作してください。'
    );
    expect(slider.getAttribute('aria-label')).toBe('倍率を変える');
    expect(button('初期値に戻す')).toBeTruthy();
  });

  it('「バーをこの位置にして」と命じると、バーがその位置になる', () => {
    const { panel, slider } = setup();
    panel.setSliderPosition(640);
    expect(slider.value).toBe('640');
  });

  it('バーを動かすと、受け取った処理がバーの位置を付けて呼ばれる', () => {
    const { handlers, slider } = setup();
    slider.value = '720';
    slider.dispatchEvent(new Event('input'));
    expect(handlers.onSliderInput).toHaveBeenCalledWith(720);
  });

  it.each([
    ['‹ 戻る', 'onBack'],
    ['保存', 'onDone'],
    ['初期値に戻す', 'onReset'],
  ] as const)('「%s」を押すと、受け取った %s が 1 回だけ呼ばれる', (name, handlerName) => {
    const { handlers, button } = setup();
    button(name).click();
    expect(handlers[handlerName]).toHaveBeenCalledTimes(1);
  });

  it('「1倍」のボタンを押すと、受け取った「倍率 1 のバーの位置」までバーが戻り、バーを動かしたときと同じ処理が呼ばれる', () => {
    const { panel, handlers, slider, button } = setup();
    panel.setSliderPosition(800);
    button('倍率を1倍に戻す').click();
    expect(slider.value).toBe('230');
    expect(handlers.onSliderInput).toHaveBeenLastCalledWith(230);
  });
});
