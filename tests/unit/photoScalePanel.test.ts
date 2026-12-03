import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPhotoScalePanel, type ScaleRows } from '@/components/photo/photoScalePanel';

/**
 * 寸法の画面（components/photo/photoScalePanel.ts）。
 * 編集画面から言われたとおりに表示を変えるだけで、背景の状態も線も自分では見ない
 */

function setup() {
  const handlers = {
    onBack: vi.fn(),
    onDone: vi.fn(),
    onAddLine: vi.fn(),
    onRemoveLine: vi.fn(),
    onSelectLine: vi.fn(),
    onLengthInput: vi.fn(),
  };
  const panel = createPhotoScalePanel(handlers);
  document.body.append(panel.element);
  const element = panel.element;
  const button = (name: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find(
      (item) => item.textContent === name || item.getAttribute('aria-label') === name
    )!;
  const rows = () => [...element.querySelectorAll<HTMLElement>('.scale-line')];
  const input = (index: number) => rows()[index].querySelector<HTMLInputElement>('input')!;
  const addRow = () => element.querySelector<HTMLButtonElement>('.scale-add')!;
  const status = () => element.querySelector<HTMLElement>('.measure-status')!;
  return { panel, handlers, element, button, rows, input, addRow, status };
}

/** 線の行に出すもの。指定しなかったものは「線 1 本・長さ無し・選んでいるのは 1 本目・追加できる・消せない」 */
const rowsOf = (patch: Partial<ScaleRows> = {}): ScaleRows => ({
  lengths: [null],
  selected: 0,
  canAdd: true,
  canRemove: false,
  ...patch,
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('寸法の画面の出し入れと中身', () => {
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

  it('見出しが「寸法」で、目的の説明（小さく）と手順の説明が並ぶ', () => {
    const { element } = setup();
    expect(element.querySelector('.edit__title')!.textContent).toBe('寸法');
    expect([...element.querySelectorAll('.sub__text.is-sub')].map((p) => p.textContent)).toEqual([
      '部屋の寸法を設定すると、家具の大きさが部屋の寸法に合わせて調整されます。',
      '誤差が出る場合があります。',
    ]);
    expect([...element.querySelectorAll('.sub__text:not(.is-sub)')].map((p) => p.textContent)).toEqual([
      '画像の中で、実際の寸法がわかっているもの（例：床や壁）にオレンジの線を合わせ、長さを入力してください。',
      '長さを入力したら、「保存」を押してください。',
    ]);
  });

  it('［＋ 線を追加］の下に、線を増やすと正確になることを添える', () => {
    const { addRow } = setup();
    expect(addRow().querySelector('.scale-add__label')!.textContent).toBe('＋ 線を追加');
    expect(addRow().querySelector('.scale-add__hint')!.textContent).toBe('線を増やすと、寸法の計算が正確になります。');
  });
});

describe('線の行', () => {
  it('「この線にして」と命じると、線ごとに「線N」・長さの欄（cm）・削除の行が並ぶ', () => {
    const { panel, rows, input } = setup();
    panel.setLines(rowsOf({ lengths: [120, null, 85], canRemove: true }));
    expect(rows().map((row) => row.querySelector('.scale-line__name')!.textContent)).toEqual(['線1', '線2', '線3']);
    expect([0, 1, 2].map((index) => input(index).value)).toEqual(['120', '', '85']);
    expect(input(1).getAttribute('aria-label')).toBe('線2に合わせた物の長さ（cm）');
    expect(input(1).placeholder).toBe('例: 120');
    expect(rows()[2].querySelector('.scale-line__remove')!.getAttribute('aria-label')).toBe('線3を削除');
  });

  it('選んでいる線の行だけ、枠を目立たせ、押されている状態にする', () => {
    const { panel, rows } = setup();
    panel.setLines(rowsOf({ lengths: [null, null], selected: 1 }));
    expect(rows().map((row) => row.classList.contains('is-selected'))).toEqual([false, true]);
    expect(rows().map((row) => row.querySelector('.scale-line__name')!.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  });

  it('消せないと言われたら［削除］を出さず、消せると言われたら出す', () => {
    const { panel, rows } = setup();
    panel.setLines(rowsOf({ canRemove: false }));
    expect(rows()[0].querySelector<HTMLButtonElement>('.scale-line__remove')!.hidden).toBe(true);
    panel.setLines(rowsOf({ canRemove: true }));
    expect(rows()[0].querySelector<HTMLButtonElement>('.scale-line__remove')!.hidden).toBe(false);
  });

  it('追加できないと言われたら［＋ 線を追加］を出さず、追加できると言われたら出す', () => {
    const { panel, addRow } = setup();
    panel.setLines(rowsOf({ canAdd: false }));
    expect(addRow().hidden).toBe(true);
    panel.setLines(rowsOf({ canAdd: true }));
    expect(addRow().hidden).toBe(false);
  });

  it('本数が変わらなければ、行を作り直さない', () => {
    const { panel, rows } = setup();
    panel.setLines(rowsOf({ lengths: [null, null] }));
    const before = rows();
    panel.setLines(rowsOf({ lengths: [120, null], selected: 1 }));
    expect(rows()).toEqual(before);
    expect(rows()[0]).toBe(before[0]);
  });

  it('本数が変わったら、行を作り直す', () => {
    const { panel, rows } = setup();
    panel.setLines(rowsOf({ lengths: [null] }));
    panel.setLines(rowsOf({ lengths: [null, null] }));
    expect(rows()).toHaveLength(2);
  });

  it('打ち込んでいる欄の値は書き換えない', () => {
    const { panel, input } = setup();
    panel.show(); // 隠れている欄には指が届かない（focus できない）
    panel.setLines(rowsOf({ lengths: [null] }));
    input(0).focus();
    input(0).value = '12';
    panel.setLines(rowsOf({ lengths: [null] }));
    expect(input(0).value).toBe('12');
  });
});

describe('押したとき', () => {
  it('［線N］の札を押すと、その線の番号を付けて「線を選んだ」処理が呼ばれる', () => {
    const { panel, handlers, rows } = setup();
    panel.setLines(rowsOf({ lengths: [null, null] }));
    rows()[1].querySelector<HTMLButtonElement>('.scale-line__name')!.click();
    expect(handlers.onSelectLine).toHaveBeenCalledWith(1);
  });

  it('長さの欄を押すと、その線の番号を付けて「線を選んだ」処理が呼ばれる', () => {
    const { panel, handlers, input } = setup();
    panel.setLines(rowsOf({ lengths: [null, null] }));
    input(1).dispatchEvent(new Event('focus'));
    expect(handlers.onSelectLine).toHaveBeenCalledWith(1);
  });

  it('長さの欄を確定すると、線の番号と入れた文字をそのまま付けて処理が呼ばれる', () => {
    const { panel, handlers, input } = setup();
    panel.setLines(rowsOf({ lengths: [null, null] }));
    input(1).value = '3';
    input(1).dispatchEvent(new Event('change'));
    expect(handlers.onLengthInput).toHaveBeenCalledWith(1, '3');
  });

  it('［削除］を押すと、その線の番号を付けて処理が呼ばれる', () => {
    const { panel, handlers, button } = setup();
    panel.setLines(rowsOf({ lengths: [null, null], canRemove: true }));
    button('線2を削除').click();
    expect(handlers.onRemoveLine).toHaveBeenCalledWith(1);
  });

  it('［＋ 線を追加］・「‹ 戻る」・「保存」を押すと、それぞれの処理が 1 回だけ呼ばれる', () => {
    const { handlers, addRow, button } = setup();
    addRow().click();
    button('‹ 戻る').click();
    button('保存').click();
    expect(handlers.onAddLine).toHaveBeenCalledTimes(1);
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
    expect(handlers.onDone).toHaveBeenCalledTimes(1);
  });
});

describe('計算の進み具合の 1 行', () => {
  it('作った直後は隠れている', () => {
    const { status } = setup();
    expect(status().hidden).toBe(true);
    expect(status().getAttribute('role')).toBe('status');
  });

  it('「解析中を出して」と命じると、✻ と文と、始まってからの秒数を出し、秒数は進む', () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    const { panel, status } = setup();
    panel.showAnalyzing(100_000 - 12_400);
    expect(status().hidden).toBe(false);
    expect(status().classList.contains('is-running')).toBe(true);
    expect(status().querySelector('.measure-status__glyph')!.textContent).toBe('✻');
    expect(status().textContent).toContain('写真を解析しています…');
    expect(status().querySelector('.measure-status__seconds')!.textContent).toBe('12秒');
    vi.advanceTimersByTime(1000);
    expect(status().querySelector('.measure-status__seconds')!.textContent).toBe('13秒');
  });

  it('線の端の奥行きが分からなかったときの理由を出す', () => {
    const { panel, status } = setup();
    panel.showFailed('lines');
    expect(status().hidden).toBe(false);
    expect(status().classList.contains('is-error')).toBe(true);
    expect(status().querySelector('.measure-status__glyph')!.textContent).toBe('!');
    expect(status().textContent).toContain('線の端の奥行きが分からないため、室内の寸法を計算できませんでした。');
  });

  it('ほかの理由で計算できなかったときの文を出す', () => {
    const { panel, status } = setup();
    panel.showFailed('compute');
    expect(status().textContent).toContain('室内の寸法を計算できませんでした。');
    expect(status().textContent).not.toContain('線の端');
  });

  it('解析中から失敗に変わると、秒数を消し、進まなくなる', () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    const { panel, status } = setup();
    panel.showAnalyzing(100_000 - 3_000);
    panel.showFailed('compute');
    expect(status().classList.contains('is-running')).toBe(false);
    expect(status().querySelector('.measure-status__seconds')!.textContent).toBe('');
    vi.advanceTimersByTime(2000);
    expect(status().querySelector('.measure-status__seconds')!.textContent).toBe('');
  });

  it('「隠して」と命じると消える', () => {
    const { panel, status } = setup();
    panel.showFailed('lines');
    panel.hideStatus();
    expect(status().hidden).toBe(true);
  });
});

describe('「戻る」と「保存」の状態', () => {
  it('押せなくしてと言われたら、「戻る」も「保存」も押せない', () => {
    const { panel, button } = setup();
    panel.setSaveState({ locked: true, pending: false });
    expect(button('‹ 戻る').disabled).toBe(true);
    expect(button('保存').disabled).toBe(true);
    panel.setSaveState({ locked: false, pending: false });
    expect(button('‹ 戻る').disabled).toBe(false);
    expect(button('保存').disabled).toBe(false);
  });

  it('光らせてと言われたら「保存」を光らせ、言われなくなったら消す', () => {
    const { panel, button } = setup();
    panel.setSaveState({ locked: false, pending: true });
    expect(button('保存').classList.contains('is-pending')).toBe(true);
    panel.setSaveState({ locked: false, pending: false });
    expect(button('保存').classList.contains('is-pending')).toBe(false);
  });
});
