/**
 * 写真の右下（全画面のボタンの左）の丸いボタン。計測した線と長さを、家具を置く通常の画面でも写真の上に出す・隠す。
 *
 * 見た目だけを受け持つ。いつ出すか・押されている見た目にするか・押されたら何をするかは
 * 編集画面（screens/editorScreen.ts）が決める。押しても自分では見た目を変えない（状態が変わってから命じられる）
 */

import { createIcon } from '@/ui/icons';

export interface ScaleLinesToggle {
  element: HTMLButtonElement;
  show(): void;
  hide(): void;
  /** 線を出している（押されている）見た目にするか */
  setPressed(pressed: boolean): void;
}

/** 作った直後は隠れていて、押されていない見た目 */
export function createScaleLinesToggle({ onToggle }: { onToggle: () => void }): ScaleLinesToggle {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'view-lines';
  button.append(createIcon('ruler'));
  // 写真の上の操作（家具を掴むなど）に押した指を渡さない
  button.addEventListener('pointerdown', (event) => event.stopPropagation());
  button.addEventListener('click', onToggle);
  button.hidden = true;

  function setPressed(pressed: boolean): void {
    button.setAttribute('aria-pressed', String(pressed));
    button.setAttribute('aria-label', pressed ? '計測した線を隠す' : '計測した線を表示');
  }
  setPressed(false);

  return {
    element: button,
    show: () => {
      button.hidden = false;
    },
    hide: () => {
      button.hidden = true;
    },
    setPressed,
  };
}
