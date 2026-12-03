/**
 * 写真モードで、写真の右上に重ねる［⋯］。押すと背景の編集メニューが下から出る。
 *
 *   背景の画像を変更                  … 画像を選び直す
 *   拡大・縮小                        … components/photo/photoFramePanel.ts（下のパネルに出す。ui/photoPanel.ts）
 *   計測                              … components/photo/photoScalePanel.ts
 *   家具を隠す範囲                    … ui/maskPanel.ts
 *   背景の画像を外す                  … 赤い文字（取り消せない）
 *
 * **背景の操作はタブにせず、写真の上に置く。** 前は下のパネルに「背景」タブがあり、そこに［背景の画像を変更］と［✎ 編集］を並べていた。
 * どれも写真を選んだ直後か、うまく合わないときにだけ使う操作なので、いつもタブを 1 つ取るほどではない。
 * 写真の上に置けば、写真の操作だと見て分かる。
 *
 * 見た目だけを受け持つ。いつ出すか・項目を押したら何をするかは編集画面（screens/editorScreen.ts）が決める。
 * 背景の状態もモードも、ここでは見に行かない。
 * 押せるのは丸の部分だけ。まわりの指の操作（家具のドラッグ）は下のキャンバスに通す（style.css の .photo-menu）
 */

import { createMenuSheet } from '@/components/common/menuSheet';
import { createIcon } from '@/ui/icons';

export interface BackgroundEditMenuHandlers {
  /** 背景の画像を変更 */
  onChangeBackground: () => void;
  /** 拡大・縮小 */
  onFrame: () => void;
  /** 計測 */
  onScale: () => void;
  /** 家具を隠す範囲 */
  onMask: () => void;
  /** 背景の画像を外す */
  onRemoveBackground: () => void;
}

export interface BackgroundEditMenu {
  /** ［⋯］とメニューの入れ物。3D の絵の上に置く */
  element: HTMLElement;
  /** ［⋯］を出す */
  show(): void;
  /** ［⋯］を隠す。メニューが開いていれば閉じる */
  hide(): void;
}

/** 作った直後は［⋯］が隠れている。出すかどうかは作った側がすぐ命じる */
export function createBackgroundEditMenu(handlers: BackgroundEditMenuHandlers): BackgroundEditMenu {
  const element = document.createElement('div');
  element.className = 'photo-menu';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'photo-menu__button';
  button.setAttribute('aria-label', '背景の編集');
  button.append(createIcon('more'));
  button.hidden = true;

  const menu = createMenuSheet(
    [
      { icon: 'image', label: '背景の画像を変更', run: handlers.onChangeBackground },
      { icon: 'frame', label: '拡大・縮小', run: handlers.onFrame },
      { icon: 'ruler', label: '計測', run: handlers.onScale },
      { icon: 'layers', label: '家具を隠す範囲', run: handlers.onMask },
      { icon: 'trash', label: '背景の画像を外す', run: handlers.onRemoveBackground, danger: true },
    ],
    '背景の編集'
  );
  button.addEventListener('click', menu.open);

  element.append(button, menu.element);

  return {
    element,
    show: () => {
      button.hidden = false;
    },
    hide: () => {
      button.hidden = true;
      menu.close();
    },
  };
}
