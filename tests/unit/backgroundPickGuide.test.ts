import { describe, expect, it, vi } from 'vitest';
import { createBackgroundPickGuide } from '@/components/photo/backgroundPickGuide';

/**
 * 背景を選ぶ案内（components/photo/backgroundPickGuide.ts）。
 * 編集画面から言われたとおりに表示を変えるだけで、背景の状態もモードも自分では見ない
 */

const IDLE_TEXT = '選択した画像の上に家具を置くことができます';
const FAILED_TEXT = '背景の画像を読み込めませんでした。別の画像をお試しください';

function setup() {
  const onPick = vi.fn();
  const guide = createBackgroundPickGuide({ onPick });
  document.body.append(guide.element);
  const button = guide.element.querySelector('button')!;
  const note = guide.element.querySelector('.hint')!;
  return { guide, onPick, button, note };
}

describe('案内の部品', () => {
  it('「通常の案内を表示して」と命じると、案内が表示され、案内文が通常の文になる', () => {
    const { guide, note } = setup();
    guide.showIdle();
    expect(guide.element.hidden).toBe(false);
    expect(note.textContent).toBe(IDLE_TEXT);
  });

  it('「失敗の案内を表示して」と命じると、案内が表示され、案内文が失敗の文になり、赤字になる', () => {
    const { guide, note } = setup();
    guide.showFailed();
    expect(guide.element.hidden).toBe(false);
    expect(note.textContent).toBe(FAILED_TEXT);
    expect(note.classList.contains('is-error')).toBe(true);
  });

  it('失敗の案内のあとに「通常の案内を表示して」と命じると、赤字ではなくなり、案内文も通常の文に戻る', () => {
    const { guide, note } = setup();
    guide.showFailed();
    guide.showIdle();
    expect(note.textContent).toBe(IDLE_TEXT);
    expect(note.classList.contains('is-error')).toBe(false);
  });

  it('「案内を隠して」と命じると、案内が画面から消える', () => {
    const { guide } = setup();
    guide.showIdle();
    guide.hide();
    expect(guide.element.hidden).toBe(true);
  });

  it('［背景の画像を選ぶ］を押すと、作るときに渡しておいた処理が 1 回だけ呼ばれる', () => {
    const { onPick, button } = setup();
    button.click();
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('要素の名前（viewport__empty）とボタンの文言が、作り替えの前と同じ', () => {
    const { guide, button } = setup();
    expect(guide.element.classList.contains('viewport__empty')).toBe(true);
    expect(button.textContent).toBe('背景の画像を選ぶ');
  });
});
