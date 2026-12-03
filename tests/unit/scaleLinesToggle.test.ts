import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScaleLinesToggle } from '@/components/photo/scaleLinesToggle';

/**
 * 写真の右下の、計測した線の表示を切り替えるボタン（components/photo/scaleLinesToggle.ts）。
 * 編集画面から言われたとおりに出し入れと押されている見た目を変えるだけで、背景の状態は自分では見ない
 */

function setup() {
  const onToggle = vi.fn();
  const toggle = createScaleLinesToggle({ onToggle });
  document.body.append(toggle.element);
  return { toggle, onToggle, button: toggle.element };
}

afterEach(() => document.body.replaceChildren());

describe('線の表示を切り替えるボタン', () => {
  it('作った直後は隠れていて、押されていない見た目', () => {
    const { button } = setup();
    expect(button.hidden).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('計測した線を表示');
  });

  it('「出して」と命じると表示され、「隠して」と命じると消える', () => {
    const { toggle, button } = setup();
    toggle.show();
    expect(button.hidden).toBe(false);
    toggle.hide();
    expect(button.hidden).toBe(true);
  });

  it('「押されている見た目にして」と命じると、押されている見た目と読み上げの名前に変わる', () => {
    const { toggle, button } = setup();
    toggle.setPressed(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('計測した線を隠す');
    toggle.setPressed(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('計測した線を表示');
  });

  it('押すと、受け取った処理が 1 回だけ呼ばれる。自分では見た目を変えない', () => {
    const { onToggle, button } = setup();
    button.click();
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('押した指を、下の写真の操作（家具を掴むなど）に渡さない', () => {
    const { button } = setup();
    const below = vi.fn();
    document.body.addEventListener('pointerdown', below);
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(below).not.toHaveBeenCalled();
  });
});
