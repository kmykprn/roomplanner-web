import { expect, test, type Page } from '@playwright/test';
import { enterEditor } from './helpers';

/**
 * 背景の差し替え（core/photoState.ts の replaceBackgroundPhoto）。docs/design/photo-mode-empty.md。
 *
 * 差し替えに成功したかを返す。次の画面へ進むこと（拡大・縮小の画面を開く・写真の解析を始める）は、
 * 編集画面（screens/editorScreen.ts）の役目なので、ここではしない
 */

async function openEmpty(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('.sheet').first().waitFor();
  await enterEditor(page);
}

test('描ける写真なら「写真あり」になり、成功を返す', async ({ page }) => {
  await openEmpty(page);
  const result = await page.evaluate(async () => {
    const { photoState, replaceBackgroundPhoto } = await import('/src/core/photoState.ts');
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
    const ok = await replaceBackgroundPhoto(new File([blob], 'room.png', { type: 'image/png' }));
    return { ok, status: photoState.get().backgroundStatus };
  });
  expect(result).toEqual({ ok: true, status: 'ready' });
});

test('描けない写真なら「失敗」になり、失敗を返す', async ({ page }) => {
  await openEmpty(page);
  const result = await page.evaluate(async () => {
    const { photoState, replaceBackgroundPhoto } = await import('/src/core/photoState.ts');
    const ok = await replaceBackgroundPhoto(new File(['これは画像ではない'], 'broken.jpg', { type: 'image/jpeg' }));
    return { ok, status: photoState.get().backgroundStatus };
  });
  expect(result).toEqual({ ok: false, status: 'failed' });
});

test('差し替えに成功しても、自分では拡大・縮小の画面を開かず、写真の解析も始めない', async ({ page }) => {
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (/\.onnx(\?|$)/.test(request.url())) modelRequests.push(request.url());
  });
  await openEmpty(page);
  const isFramingPhoto = await page.evaluate(async () => {
    const { photoState, replaceBackgroundPhoto } = await import('/src/core/photoState.ts');
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
    await replaceBackgroundPhoto(new File([blob], 'room.png', { type: 'image/png' }));
    return photoState.get().isFramingPhoto;
  });
  expect(isFramingPhoto).toBe(false);
  // 解析が始まれば、解析のモデル（.onnx）を読みに行く
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  expect(modelRequests).toEqual([]);
});
