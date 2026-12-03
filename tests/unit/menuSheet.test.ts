import { describe, expect, it, vi } from 'vitest';
import { createMenuSheet } from '@/components/common/menuSheet';

/**
 * 下から出るメニュー（components/common/menuSheet.ts）。
 * 写真の右上の［⋯］と、ホームのタイルの ⋯ の両方で使う
 */

function setup() {
  const rename = vi.fn();
  const remove = vi.fn();
  const sheet = createMenuSheet(
    [
      { icon: 'pencil', label: '名前を変える', run: rename },
      { icon: 'trash', label: '削除', run: remove, danger: true },
    ],
    'リビング のメニュー'
  );
  document.body.append(sheet.element);
  const items = [...sheet.element.querySelectorAll<HTMLButtonElement>('.bg-menu__item')];
  const dim = sheet.element.querySelector<HTMLElement>('.bg-menu__dim')!;
  return { sheet, rename, remove, items, dim };
}

describe('下から出るメニュー', () => {
  it('作った直後は閉じていて、「開いて」と命じると表示され、「閉じて」と命じると消える', () => {
    const { sheet } = setup();
    expect(sheet.element.hidden).toBe(true);
    sheet.open();
    expect(sheet.element.hidden).toBe(false);
    sheet.close();
    expect(sheet.element.hidden).toBe(true);
  });

  it('項目を押すと、メニューが閉じてから、その項目の処理が 1 回呼ばれる', () => {
    const { sheet, rename, items } = setup();
    let hiddenWhenRun: boolean | null = null;
    rename.mockImplementation(() => {
      hiddenWhenRun = sheet.element.hidden;
    });
    sheet.open();
    items[0].click();
    expect(rename).toHaveBeenCalledTimes(1);
    expect(hiddenWhenRun).toBe(true);
  });

  it('暗くなった所を押すと、項目の処理は呼ばれずにメニューが閉じる', () => {
    const { sheet, rename, remove, dim } = setup();
    sheet.open();
    dim.click();
    expect(sheet.element.hidden).toBe(true);
    expect(rename).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('赤い文字にすると決めた項目だけ、赤い文字の印が付く', () => {
    const { items } = setup();
    expect(items.map((item) => item.classList.contains('is-danger'))).toEqual([false, true]);
  });

  it('作るときに渡した名前が、メニューの読み上げ用の名前になる', () => {
    const { sheet } = setup();
    expect(sheet.element.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('リビング のメニュー');
  });
});
