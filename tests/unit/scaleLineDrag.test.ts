import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

/**
 * 計測の画面で、1 本指で線の端を動かす操作（interaction/scaleLineDrag.ts）。
 *
 * iPhone の Safari では、指の知らせ（置いた・動かした・離した）が欠けたり、
 * 2 本目の指も「1 本目の指（isPrimary）」と報告されたりすることがある（WebKit の不具合）。
 * そのせいで、線をタップしたあとに 2 本指で触ると線の端が飛んでいた。
 * どんな順番で知らせが来ても、端を動かすのは「端を掴んだ指」だけで、ほかの指が触れたら離すことを確かめる
 */

vi.mock('@/core/photoState', async () => {
  const { createStore } = await vi.importActual<typeof import('@/core/store')>('@/core/store');
  return {
    photoState: createStore<Record<string, unknown>>({}),
    selectScaleLine: vi.fn(),
    updateScaleLine: vi.fn(),
  };
});

import { createScaleLineDrag } from '@/interaction/scaleLineDrag';
import { photoState, updateScaleLine } from '@/core/photoState';

/** キャンバスの大きさ（CSS px）。見え方は写真の全体（倍率 1）なので、写真の割合 × この大きさが画面の位置 */
const WIDTH = 400;
const HEIGHT = 300;
/** 線 1 本。端 a は画面の (100, 150)、端 b は (300, 150) */
const LINE = { a: { x: 0.25, y: 0.5 }, b: { x: 0.75, y: 0.5 }, length: null };
const END_A = { x: 100, y: 150 };

let canvas: HTMLCanvasElement;
/** 端を動かしている間の知らせ（拡大鏡のため） */
let onDrag: Mock;

function send(type: string, pointerId: number, at: { x: number; y: number }, isPrimary = true): void {
  canvas.dispatchEvent(new PointerEvent(type, { pointerId, isPrimary, clientX: at.x, clientY: at.y, bubbles: true, pointerType: 'touch' }));
}

/** 端 a が動いた先（写真の割合）。動いていなければ undefined */
const movedEndA = () => {
  const calls = (updateScaleLine as Mock).mock.calls.filter(([, patch]) => 'a' in patch);
  return calls.length ? calls[calls.length - 1][1].a : undefined;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  (updateScaleLine as Mock).mockClear();
  photoState.set({ scaleLines: [LINE], selectedScaleLine: 0, view: { scale: 1, centerX: 0.5, centerY: 0.5 } } as never);
  canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 0, y: 0, toJSON: () => ({}) });
  canvas.setPointerCapture = vi.fn();
  document.body.append(canvas);
  onDrag = vi.fn();
  createScaleLineDrag(canvas, () => true, { onDrag });
});

afterEach(() => {
  // 指を全部離したことにして、次のテストに持ち越さない
  for (let id = 1; id <= 9; id += 1) send('pointerup', id, { x: 0, y: 0 });
  canvas.remove();
  vi.useRealTimers();
});

describe('1 本指で線の端を動かす', () => {
  it('端を押してなぞると、その端が指についてくる', () => {
    send('pointerdown', 1, END_A);
    send('pointermove', 1, { x: 80, y: 120 });
    expect(movedEndA()).toEqual({ x: 0.2, y: 0.4 });
  });

  it('端から 32px より離れた所を押してなぞっても、端は動かない', () => {
    send('pointerdown', 1, { x: END_A.x + 40, y: END_A.y });
    send('pointermove', 1, { x: 80, y: 120 });
    expect(updateScaleLine).not.toHaveBeenCalled();
  });

  it('指を離したあとに、別の指で端を押せばまた掴める', () => {
    send('pointerdown', 1, END_A);
    send('pointerup', 1, END_A);
    send('pointerdown', 2, END_A);
    send('pointermove', 2, { x: 80, y: 120 });
    expect(movedEndA()).toEqual({ x: 0.2, y: 0.4 });
  });
});

describe('2 本目の指が触れたとき', () => {
  it('端を動かしている最中に 2 本目の指が触れたら離し、どちらの指を動かしても端は動かない', () => {
    send('pointerdown', 1, END_A);
    send('pointermove', 1, { x: 90, y: 150 });
    (updateScaleLine as Mock).mockClear();
    send('pointerdown', 2, { x: 200, y: 100 }, false);
    send('pointermove', 1, { x: 60, y: 150 });
    send('pointermove', 2, { x: 250, y: 80 }, false);
    expect(updateScaleLine).not.toHaveBeenCalled();
  });

  it('2 本目の指も「1 本目」と報告されても、ほかの指が触れている間は端を掴まない', () => {
    send('pointerdown', 1, { x: 200, y: 60 });
    send('pointerdown', 2, END_A, true);
    send('pointermove', 2, { x: 80, y: 120 }, true);
    send('pointermove', 1, { x: 220, y: 40 }, true);
    expect(updateScaleLine).not.toHaveBeenCalled();
  });

  it('端を掴んだ指とは別の指の動きでは、「1 本目」と報告されても端を動かさない', () => {
    send('pointerdown', 1, END_A);
    send('pointermove', 2, { x: 350, y: 20 }, true);
    expect(updateScaleLine).not.toHaveBeenCalled();
  });
});

describe('知らせが欠けたとき（iPhone の Safari）', () => {
  it('端を掴んだ指の「離した」が届かなくても、次に触れた指の動きで端が飛ばない', () => {
    send('pointerdown', 1, END_A);
    // 指 1 の pointerup が届かない
    send('pointerdown', 2, { x: 350, y: 20 }, true);
    send('pointermove', 2, { x: 360, y: 30 }, true);
    expect(updateScaleLine).not.toHaveBeenCalled();
  });

  it('「離した」が届かなかった指は、しばらく何の知らせも無ければ触れていないものとみなし、また端を掴める', () => {
    send('pointerdown', 1, { x: 200, y: 60 });
    // 指 1 の pointerup が届かないまま時間が経つ
    vi.advanceTimersByTime(2000);
    send('pointerdown', 2, END_A);
    send('pointermove', 2, { x: 80, y: 120 });
    expect(movedEndA()).toEqual({ x: 0.2, y: 0.4 });
  });

  it('じっと置いたままの指でも、少しの間はまだ触れているものとみなす（2 本指の操作の途中で端を掴まない）', () => {
    send('pointerdown', 1, { x: 200, y: 60 });
    vi.advanceTimersByTime(500);
    send('pointerdown', 2, END_A, true);
    send('pointermove', 2, { x: 80, y: 120 }, true);
    expect(updateScaleLine).not.toHaveBeenCalled();
  });

  it('キャンバスの外で指を離しても、離したものとして数える', () => {
    send('pointerdown', 1, { x: 200, y: 60 });
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    send('pointerdown', 2, END_A);
    send('pointermove', 2, { x: 80, y: 120 });
    expect(movedEndA()).toEqual({ x: 0.2, y: 0.4 });
  });
});

describe('端を動かしている間の知らせ（拡大鏡のため）', () => {
  it('端を掴んだ瞬間に、端の位置・もう一方の端・指の位置を知らせる', () => {
    send('pointerdown', 1, { x: 104, y: 152 });
    expect(onDrag).toHaveBeenLastCalledWith({ end: LINE.a, other: LINE.b, finger: { x: 104, y: 152 } });
  });

  it('動かすたびに、動いたあとの端の位置と指の位置を知らせる', () => {
    send('pointerdown', 1, END_A);
    send('pointermove', 1, { x: 80, y: 120 });
    expect(onDrag).toHaveBeenLastCalledWith({ end: { x: 0.2, y: 0.4 }, other: LINE.b, finger: { x: 80, y: 120 } });
  });

  it('指を離すと、終わったこと（null）を知らせる', () => {
    send('pointerdown', 1, END_A);
    send('pointerup', 1, END_A);
    expect(onDrag).toHaveBeenLastCalledWith(null);
  });

  it('2 本目の指が触れて端を離したときも、終わったことを知らせる', () => {
    send('pointerdown', 1, END_A);
    send('pointerdown', 2, { x: 300, y: 50 }, false);
    expect(onDrag).toHaveBeenLastCalledWith(null);
  });

  it('端を掴んでいないときは知らせない', () => {
    send('pointerdown', 1, { x: 200, y: 60 });
    send('pointermove', 1, { x: 210, y: 70 });
    send('pointerup', 1, { x: 210, y: 70 });
    expect(onDrag).not.toHaveBeenCalled();
  });
});

describe('端を動かせる範囲（見えている範囲の中）', () => {
  /** 下の 50px が下のパネルに隠れている、として作り直す */
  function withVisibleArea(): void {
    canvas.remove();
    canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 0, y: 0, toJSON: () => ({}) });
    canvas.setPointerCapture = vi.fn();
    document.body.append(canvas);
    createScaleLineDrag(canvas, () => true, { onDrag, visibleArea: () => ({ left: 0, top: 0, right: WIDTH, bottom: HEIGHT - 50 }) });
  }

  it('見えている範囲の下の縁より下へなぞっても、端は縁から 10px 内側で止まる（下のパネルに隠れない）', () => {
    withVisibleArea();
    send('pointerdown', 1, END_A);
    send('pointermove', 1, { x: 100, y: 290 });
    expect(movedEndA()).toEqual({ x: 0.25, y: (HEIGHT - 50 - 10) / HEIGHT });
  });

  it('左右と上の縁でも、縁から 10px 内側で止まる（端の十字が切れない）', () => {
    withVisibleArea();
    send('pointerdown', 1, END_A);
    send('pointermove', 1, { x: -30, y: -30 });
    expect(movedEndA()).toEqual({ x: 10 / WIDTH, y: 10 / HEIGHT });
  });

  it('拡大鏡に知らせる指の位置は、止めた端ではなく指そのものの位置', () => {
    withVisibleArea();
    send('pointerdown', 1, END_A);
    send('pointermove', 1, { x: 100, y: 290 });
    expect(onDrag).toHaveBeenLastCalledWith(expect.objectContaining({ finger: { x: 100, y: 290 } }));
  });
});
