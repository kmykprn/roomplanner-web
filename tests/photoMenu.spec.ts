import { enterEditor } from './helpers';
import { expect, test, type Page } from '@playwright/test';

/**
 * 写真モードには「背景」タブを置かず、写真の右上の［⋯］から背景の操作を選ぶ（components/backgroundEditMenu.ts）。
 * ［⋯］は写真があるときだけ出す。押すとメニューが下から出て、選んだ調整の画面は下のパネルに出る。
 * 終えると下のパネルは置いた家具の一覧に戻る。
 *
 * ［⋯］を出すかの判断・メニューの開け閉め・項目を押したときに呼ぶ処理は、単体テストで確かめる
 * （tests/unit/editorScreen.test.ts・backgroundEditMenu.test.ts・menuSheet.test.ts）。
 * ここでは、画面の配置や見た目の設定、複数の部品をまたぐ流れだけを確かめる
 */
/** 写真モードの編集画面を開き、写真があることにする（写真の解析は走らせない） */
async function openWithPhoto(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('.sheet').first().waitFor();
  await enterEditor(page);
  await page.evaluate(async () => {
    const { photoState } = await import('/src/core/photoState.ts');
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 3;
    photoState.set({ backgroundStatus: 'ready', backgroundUrl: canvas.toDataURL(), backgroundAspect: 4 / 3, backgroundName: 'room.png' });
  });
}

const more = (page: Page) => page.locator('.photo-menu__button');
const menu = (page: Page) => page.getByRole('dialog', { name: '背景の編集' });

test('［⋯］は写真の右上の角に出て、押せるのは丸の部分だけ。全画面の間は消える', async ({ page }) => {
  await openWithPhoto(page);
  await expect(more(page)).toBeVisible();
  const [button, viewport] = await Promise.all([more(page).boundingBox(), page.locator('.viewport').boundingBox()]);
  // 右上の角の近く
  expect(viewport!.x + viewport!.width - (button!.x + button!.width)).toBeLessThan(20);
  expect(button!.y - viewport!.y).toBeLessThan(20);
  // 押せるのは丸の部分だけ。丸のすぐ左に置いた指は、下の 3D の絵に届く
  const hit = await page.evaluate(([x, y, w, h]) => {
    const at = (px: number, py: number) => document.elementFromPoint(px, py);
    return {
      center: at(x + w / 2, y + h / 2)?.closest('.photo-menu__button') !== null,
      left: at(x - 4, y + h / 2)?.tagName,
    };
  }, [button!.x, button!.y, button!.width, button!.height]);
  expect(hit.center).toBe(true);
  expect(hit.left).toBe('CANVAS');
  // 全画面にすると［⋯］は消え、やめるとまた出る
  await page.locator('.view-full').click();
  await expect(more(page)).toBeHidden();
  await page.locator('.view-full').click();
  await expect(more(page)).toBeVisible();
});

test('写真モードの下のパネルにはタブが無く、置いた家具の一覧を出す', async ({ page }) => {
  await openWithPhoto(page);
  await expect(page.locator('.sheet__tabs')).toBeHidden();
  await expect(page.locator('.manage__title')).toBeVisible();
  await expect(page.getByRole('button', { name: '背景の画像を変更' })).toHaveCount(0);
});

test('［⋯］を押すとメニューが出て、選んだ調整の画面が下のパネルに出る。終えると一覧に戻る', async ({ page }) => {
  await openWithPhoto(page);
  await more(page).click();
  await expect(menu(page).getByRole('button')).toHaveText(['背景の画像を変更', '拡大・縮小', '寸法', '家具を隠す範囲', '背景の画像を外す']);
  await menu(page).getByRole('button', { name: '寸法' }).click();
  await expect(menu(page)).toBeHidden();
  expect(await page.evaluate(async () => (await import('/src/core/photoState.ts')).photoState.get().isScaling)).toBe(true);
  // 調整の画面に入っている間は、［⋯］と一覧を出さない
  await expect(more(page)).toBeHidden();
  await expect(page.locator('.manage__title')).toHaveCount(0);
  await page.locator('.sub:visible button', { hasText: '戻る' }).click();
  await expect(page.locator('.manage__title')).toBeVisible();
  await expect(more(page)).toBeVisible();
});

test('調整の画面の途中で部屋に切り替えたら、その画面を終える（1 本指が取られたままにしない）', async ({ page }) => {
  await openWithPhoto(page);
  await more(page).click();
  await menu(page).getByRole('button', { name: '家具を隠す範囲' }).click();
  await page.evaluate(async () => (await import('/src/core/mode.ts')).setMode('room'));
  expect(await page.evaluate(async () => (await import('/src/core/photoState.ts')).photoState.get().isMasking)).toBe(false);
});
