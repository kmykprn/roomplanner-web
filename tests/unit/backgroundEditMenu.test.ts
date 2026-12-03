import { describe, expect, it, vi } from 'vitest';
import { createBackgroundEditMenu } from '@/components/photo/backgroundEditMenu';

/**
 * 写真の右上の［⋯］と、背景の編集メニュー（components/photo/backgroundEditMenu.ts）。
 * 編集画面から言われたとおりに［⋯］を出し入れするだけで、背景の状態もモードも自分では見ない
 */

const LABELS = ['背景の画像を変更', '拡大・縮小', '寸法', '家具を隠す範囲', '背景の画像を外す'];

function setup() {
  const handlers = {
    onChangeBackground: vi.fn(),
    onFrame: vi.fn(),
    onScale: vi.fn(),
    onMask: vi.fn(),
    onRemoveBackground: vi.fn(),
  };
  const menu = createBackgroundEditMenu(handlers);
  document.body.append(menu.element);
  const button = menu.element.querySelector<HTMLButtonElement>('.photo-menu__button')!;
  const sheet = menu.element.querySelector<HTMLElement>('.bg-menu')!;
  const items = [...menu.element.querySelectorAll<HTMLButtonElement>('.bg-menu__item')];
  return { menu, handlers, button, sheet, items };
}

describe('［⋯］のボタンと背景の編集メニュー', () => {
  it('作った直後は［⋯］が隠れている', () => {
    const { button } = setup();
    expect(button.hidden).toBe(true);
  });

  it('「［⋯］を出して」と命じると表示され、「隠して」と命じると消える', () => {
    const { menu, button } = setup();
    menu.show();
    expect(button.hidden).toBe(false);
    menu.hide();
    expect(button.hidden).toBe(true);
  });

  it('メニューを開いたまま「隠して」と命じると、メニューも閉じる', () => {
    const { menu, button, sheet } = setup();
    menu.show();
    button.click();
    expect(sheet.hidden).toBe(false);
    menu.hide();
    expect(sheet.hidden).toBe(true);
  });

  it('［⋯］を押すとメニューが開き、項目が決まった順に並ぶ', () => {
    const { menu, button, sheet, items } = setup();
    menu.show();
    button.click();
    expect(sheet.hidden).toBe(false);
    expect(items.map((item) => item.textContent)).toEqual(LABELS);
  });

  it.each([
    ['背景の画像を変更', 'onChangeBackground'],
    ['拡大・縮小', 'onFrame'],
    ['寸法', 'onScale'],
    ['家具を隠す範囲', 'onMask'],
    ['背景の画像を外す', 'onRemoveBackground'],
  ] as const)('「%s」を押すと、作るときに渡した %s が 1 回だけ呼ばれる', (label, handlerName) => {
    const { menu, handlers, button, items } = setup();
    menu.show();
    button.click();
    items.find((item) => item.textContent === label)!.click();
    expect(handlers[handlerName]).toHaveBeenCalledTimes(1);
    const others = Object.entries(handlers).filter(([name]) => name !== handlerName);
    for (const [, handler] of others) expect(handler).not.toHaveBeenCalled();
  });

  it('「背景の画像を外す」だけが赤い文字になる', () => {
    const { items } = setup();
    expect(items.filter((item) => item.classList.contains('is-danger')).map((item) => item.textContent)).toEqual(['背景の画像を外す']);
  });

  it('要素の名前と、［⋯］の読み上げ用の名前が、作り替えの前と同じ', () => {
    const { menu, button, sheet } = setup();
    expect(menu.element.classList.contains('photo-menu')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('背景の編集');
    expect(sheet.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('背景の編集');
  });
});
