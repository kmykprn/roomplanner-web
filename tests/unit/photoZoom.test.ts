import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

/**
 * 2 本指で写真に寄る操作（interaction/photoZoom.ts）。
 *
 * 指がちょうど 2 本触れているときだけ動く。iPhone の Safari では、タップの直後などに
 * 「指を離した」の知らせが届かないことがあり、届かなかった指が数に残ると 3 本扱いになって、
 * それ以降ずっと寄れなくなっていた。取り残された指を忘れることを確かめる
 */

vi.mock('@/core/photoState', async () => {
  const { createStore } = await vi.importActual<typeof import('@/core/store')>('@/core/store');
  return {
    photoState: createStore<Record<string, unknown>>({}),
    setPhotoView: vi.fn(),
  };
});

import { createPhotoZoom } from '@/interaction/photoZoom';
import { photoState, setPhotoView } from '@/core/photoState';

const WIDTH = 400;
const HEIGHT = 300;
let canvas: HTMLCanvasElement;
let dispose: () => void;

function send(type: string, pointerId: number, at: { x: number; y: number }, target: EventTarget = canvas): void {
  target.dispatchEvent(new PointerEvent(type, { pointerId, isPrimary: pointerId === 1, clientX: at.x, clientY: at.y, bubbles: true, pointerType: 'touch', buttons: 1 }));
}

/** 指 a と指 b を置き、互いに離れるように 5 回動かす（寄る操作） */
function pinchOut(a: number, b: number): void {
  send('pointerdown', a, { x: 180, y: 150 });
  send('pointerdown', b, { x: 220, y: 150 });
  for (let step = 1; step <= 5; step += 1) {
    send('pointermove', a, { x: 180 - step * 10, y: 150 });
    send('pointermove', b, { x: 220 + step * 10, y: 150 });
  }
}

/** 最後に入れた倍率 */
const lastScale = () => {
  const calls = (setPhotoView as Mock).mock.calls;
  return calls.length ? calls[calls.length - 1][0].scale : undefined;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  (setPhotoView as Mock).mockClear();
  photoState.set({ view: { scale: 1, centerX: 0.5, centerY: 0.5 } } as never);
  canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 0, y: 0, toJSON: () => ({}) });
  document.body.append(canvas);
  dispose = createPhotoZoom(canvas, () => true);
});

afterEach(() => {
  dispose();
  canvas.remove();
  vi.useRealTimers();
});

describe('2 本指で写真に寄る', () => {
  it('2 本指を広げると寄る', () => {
    pinchOut(1, 2);
    expect(lastScale()).toBeGreaterThan(1);
  });

  it('1 本指では寄らない', () => {
    send('pointerdown', 1, { x: 180, y: 150 });
    send('pointermove', 1, { x: 100, y: 150 });
    expect(setPhotoView).not.toHaveBeenCalled();
  });
});

describe('「指を離した」の知らせが欠けたとき（iPhone の Safari）', () => {
  it('離した知らせの無い指は、しばらく何の知らせも無ければ忘れ、次の 2 本指で寄れる', () => {
    send('pointerdown', 1, { x: 100, y: 100 });
    // 指 1 の pointerup が届かないまま時間が経つ
    vi.advanceTimersByTime(2000);
    pinchOut(2, 3);
    expect(lastScale()).toBeGreaterThan(1);
  });

  it('キャンバスの外で離した指も、離したものとして数える', () => {
    send('pointerdown', 1, { x: 100, y: 100 });
    send('pointerup', 1, { x: 100, y: 100 }, window);
    pinchOut(2, 3);
    expect(lastScale()).toBeGreaterThan(1);
  });

  it('じっと置いていた指を忘れても、その指が動けばまた数えて寄れる', () => {
    send('pointerdown', 1, { x: 180, y: 150 });
    vi.advanceTimersByTime(2000);
    send('pointerdown', 2, { x: 220, y: 150 });
    for (let step = 1; step <= 5; step += 1) {
      send('pointermove', 1, { x: 180 - step * 10, y: 150 });
      send('pointermove', 2, { x: 220 + step * 10, y: 150 });
    }
    expect(lastScale()).toBeGreaterThan(1);
  });
});
