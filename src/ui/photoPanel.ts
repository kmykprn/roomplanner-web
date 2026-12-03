/**
 * 写真モードの背景の調整の画面。写真の右上の［⋯］（components/photo/backgroundEditMenu.ts）で選んだときだけ、下のパネルに出す。
 *
 *   拡大・縮小         … components/photo/photoFramePanel.ts
 *   寸法               … ui/scalePanel.ts
 *   家具を隠す範囲     … ui/maskPanel.ts
 *
 * どれも「‹ 戻る」か「保存」で閉じ、下のパネルは置いた家具の一覧に戻る（ui/bottomSheet.ts）。
 * 前はここが「背景」タブで、［背景の画像を変更］と［✎ 編集］も並べていた（写真の右上の［⋯］に移した）
 */

import { createMaskPanel } from '@/ui/maskPanel';
import { createScalePanel } from '@/ui/scalePanel';
import { photoState } from '@/core/photoState';

export interface PhotoPanelOptions {
  /** 拡大・縮小の画面。編集画面（screens/editorScreen.ts）が作って出し入れする */
  framePanel: HTMLElement;
}

export function createPhotoPanel({ framePanel }: PhotoPanelOptions): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'photo';
  /** 家具を隠す範囲を指定する画面 */
  const mask = createMaskPanel();
  /** 寸法を合わせる画面 */
  const scale = createScalePanel();
  // 寸法と家具を隠す範囲の画面は、自分の状態（isScaling など）を見て自分で出し入れする。
  // 拡大・縮小の画面は、編集画面が出し入れする
  panel.append(framePanel, scale, mask);
  return panel;
}

/** 背景の調整の画面に入っているか（拡大・縮小・寸法・家具を隠す範囲のどれか） */
export function isAdjustingPhoto(): boolean {
  const { isMasking, isScaling, isFramingPhoto } = photoState.get();
  return isMasking || isScaling || isFramingPhoto;
}
