import { afterEach, describe, expect, it } from 'vitest';
import { createPointerLog, wantsPointerLog } from '@/debug/pointerLog';

/** 調査用の、指の知らせを画面に出す表示（debug/pointerLog.ts） */

afterEach(() => document.body.replaceChildren());

describe('調査用の指の知らせの表示', () => {
  it('URL に ?debug=pointer があるときだけ出す', () => {
    expect(wantsPointerLog('?debug=pointer')).toBe(true);
    expect(wantsPointerLog('?mode=photo&debug=pointer')).toBe(true);
    expect(wantsPointerLog('')).toBe(false);
    expect(wantsPointerLog('?debug=other')).toBe(false);
  });

  it('指を置いた・離した知らせを新しい順に出し、触れている指を見出しに出す', () => {
    const box = createPointerLog();
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, isPrimary: true, pointerType: 'touch', clientX: 10, clientY: 20, bubbles: true }));
    expect(box.textContent!.split('\n')[0]).toBe('pointer:[3] touch:0');
    expect(box.textContent!.split('\n')[1]).toMatch(/down #3 primary touch \(10,20\) CANVAS$/);
    canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, isPrimary: true, pointerType: 'touch', bubbles: true }));
    expect(box.textContent!.split('\n')[0]).toBe('pointer:[] touch:0');
    expect(box.textContent!.split('\n')[1]).toMatch(/up #3/);
  });

  it('同じ指の動いた知らせは、続く間は 1 行を書き換える', () => {
    const box = createPointerLog();
    for (let x = 0; x < 5; x += 1) {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'touch', clientX: x }));
    }
    expect(box.textContent!.split('\n').filter((line) => line.includes('move #1'))).toHaveLength(1);
    expect(box.style.pointerEvents).toBe('none');
  });
});
