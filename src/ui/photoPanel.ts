/**
 * 写真モードの背景の調整の画面。写真の右上の［⋯］（components/photo/backgroundEditMenu.ts）で選んだときだけ、下のパネルに出す。
 *
 *   拡大・縮小         … components/photo/photoFramePanel.ts
 *
 * 「‹ 戻る」か「保存」で閉じ、下のパネルは置いた家具の一覧に戻る（ui/bottomSheet.ts）。
 * 前はここが「背景」タブで、［背景の画像を変更］と［✎ 編集］も並べていた（写真の右上の［⋯］に移した）
 */

import { photoState } from '@/core/photoState';

export interface PhotoPanelOptions {
  /** 拡大・縮小の画面。編集画面（screens/editorScreen.ts）が作って出し入れする */
  framePanel: HTMLElement;
}

export function createPhotoPanel({ framePanel }: PhotoPanelOptions): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'photo';
  // 拡大・縮小の画面は、編集画面が出し入れする
  panel.append(framePanel);
  return panel;
}

/** 背景の調整の画面（拡大・縮小）に入っているか */
export function isAdjustingPhoto(): boolean {
  return photoState.get().isFramingPhoto;
}
