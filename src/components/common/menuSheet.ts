/**
 * 下から出るメニュー。外側（暗くした所）を押すか、項目を選ぶと閉じる。
 *
 * 写真の右上の［⋯］（components/photo/backgroundEditMenu.ts）と、
 * ホームのタイルの ⋯（ui/scenePage.ts）の両方で使う
 */

import { createIcon, type IconName } from '@/ui/icons';

export interface MenuItem {
  icon: IconName;
  label: string;
  run(): void;
  /** 取り消せない操作。赤い文字にする */
  danger?: boolean;
}

export interface MenuSheet {
  element: HTMLElement;
  open(): void;
  close(): void;
}

/** label はメニューの読み上げ用の名前（画面には出さない） */
export function createMenuSheet(items: MenuItem[], label: string): MenuSheet {
  const element = document.createElement('div');
  element.className = 'bg-menu';
  element.hidden = true;
  const dim = document.createElement('div');
  dim.className = 'bg-menu__dim';
  const sheet = document.createElement('div');
  sheet.className = 'bg-menu__sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', label);
  const close = (): void => {
    element.hidden = true;
  };
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = item.danger ? 'bg-menu__item is-danger' : 'bg-menu__item';
    const text = document.createElement('span');
    text.textContent = item.label;
    button.append(createIcon(item.icon), text);
    // 閉じてから選んだことをする。先に閉じないと、調整する画面の上にメニューが残る
    button.addEventListener('click', () => {
      close();
      item.run();
    });
    sheet.append(button);
  }
  dim.addEventListener('click', close);
  element.append(dim, sheet);
  return {
    element,
    open: () => {
      element.hidden = false;
    },
    close,
  };
}
