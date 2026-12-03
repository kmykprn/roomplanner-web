/**
 * 調査用：指の知らせ（pointer / touch のイベント）を画面の左上に出す。
 *
 * URL に `?debug=pointer` を付けたときだけ main.ts が作る。ふだんは読み込まれても何もしない。
 * iPhone の Safari では、指の知らせが欠けたり「1 本目の指（isPrimary）」がずれたりすることがあり、
 * ヘッドレスブラウザでは再現できない。実機で何が届いているかを見るためのもの。
 *
 * 1 行に 1 つの知らせを、新しいものを上にして最大 14 行出す。
 *   12:03:45.120 down #3 primary touch (120,340) CANVAS
 * 見出しの行には、pointer の知らせから数えた「触れている指」と、touch の知らせが言う指の数を並べる。
 * 2 つがずれていれば、pointer の知らせが欠けている。
 */

/** 残す行の数 */
const MAX_LINES = 14;

/** URL が調査用の表示を求めているか */
export function wantsPointerLog(search: string): boolean {
  return new URLSearchParams(search).get('debug') === 'pointer';
}

export function createPointerLog(): HTMLElement {
  const box = document.createElement('pre');
  box.className = 'debug-pointer-log';
  // 指の操作を邪魔しない
  box.style.cssText =
    'position:fixed;left:4px;top:4px;z-index:9999;margin:0;padding:4px 6px;max-width:96vw;' +
    'font:10px/1.35 ui-monospace,monospace;color:#fff;background:rgba(0,0,0,0.65);' +
    'border-radius:4px;pointer-events:none;white-space:pre;overflow:hidden';
  document.body.append(box);

  const lines: string[] = [];
  /** pointer の知らせから数えた、触れている指 */
  const down = new Set<number>();
  /** touch の知らせが言う、触れている指の数 */
  let touchCount = 0;

  const time = (): string => {
    const now = new Date();
    const pad = (value: number, width = 2) => String(value).padStart(width, '0');
    return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}`;
  };

  function render(): void {
    const header = `pointer:[${[...down].join(',')}] touch:${touchCount}`;
    box.textContent = [header, ...lines].join('\n');
  }

  function push(line: string): void {
    lines.unshift(`${time()} ${line}`);
    lines.length = Math.min(lines.length, MAX_LINES);
    render();
  }

  const targetName = (target: EventTarget | null): string =>
    target instanceof Element ? `${target.tagName}${target.classList[0] ? `.${target.classList[0]}` : ''}` : '-';

  // 動いた知らせは多いので、指ごとに 1 行にまとめず、最後の 1 回だけ書き換える
  let lastMove: string | null = null;
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    window.addEventListener(
      type,
      (event) => {
        if (type === 'pointerdown') down.add(event.pointerId);
        if (type === 'pointerup' || type === 'pointercancel') down.delete(event.pointerId);
        const name = type.replace('pointer', '').replace('lost', 'lost-');
        const line = `${name} #${event.pointerId} ${event.isPrimary ? 'primary' : 'second'} ${event.pointerType} (${Math.round(event.clientX)},${Math.round(event.clientY)}) ${targetName(event.target)}`;
        if (type === 'pointermove') {
          const key = `move #${event.pointerId}`;
          if (lastMove === key) lines.shift();
          lastMove = key;
        } else {
          lastMove = null;
        }
        push(line);
      },
      true
    );
  }
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) {
    window.addEventListener(
      type,
      (event) => {
        touchCount = event.touches.length;
        lastMove = null;
        push(`${type} touches=${event.touches.length}`);
      },
      { capture: true, passive: true }
    );
  }
  render();
  return box;
}
