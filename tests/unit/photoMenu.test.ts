import { describe, expect, it, vi } from 'vitest';

/**
 * 写真の右上の［⋯］（ui/photoMenu.ts）のうち「背景の画像を変更」。
 * 写真を選んで背景にする処理は自分で持たず、編集画面から受け取った処理を呼ぶだけにする
 */

vi.mock('@/core/photoState', async () => {
  const { createStore } = await vi.importActual<typeof import('@/core/store')>('@/core/store');
  return {
    photoState: createStore({ backgroundStatus: 'ready', isMasking: false, isScaling: false, isFramingPhoto: false }),
    clearBackground: vi.fn(),
    setFramingPhoto: vi.fn(),
    setMasking: vi.fn(),
    setScaling: vi.fn(),
  };
});

vi.mock('@/core/mode', async () => {
  const { createStore } = await vi.importActual<typeof import('@/core/store')>('@/core/store');
  const modeState = createStore<{ mode: 'room' | 'photo' }>({ mode: 'photo' });
  return { modeState, isPhotoMode: () => modeState.get().mode === 'photo' };
});

import { createPhotoMenu } from '@/ui/photoMenu';

describe('［⋯］の「背景の画像を変更」', () => {
  it('押すと、編集画面から受け取った処理が 1 回だけ呼ばれる', () => {
    const onChangeBackground = vi.fn();
    const element = createPhotoMenu({ onChangeBackground });
    document.body.append(element);
    element.querySelector<HTMLButtonElement>('.photo-menu__button')!.click();
    const item = [...element.querySelectorAll<HTMLButtonElement>('.bg-menu__item')].find((button) => button.textContent === '背景の画像を変更')!;
    item.click();
    expect(onChangeBackground).toHaveBeenCalledTimes(1);
  });
});
