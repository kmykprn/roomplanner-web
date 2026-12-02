import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

/**
 * 小さい単体テスト（npm run test:unit）。tests/unit/ に置く。
 *
 * 画面全体の流れや、写真を描く・端末に残すといった本物のブラウザの機能が要るものは、
 * これまでどおり Playwright（npm test、tests/*.spec.ts）で確かめる。
 * こちらは判断の関数や部品のように、本物のブラウザが無くても確かめられるものだけ。
 * ブラウザのまねをする jsdom の上で動くので、1 つが 1 秒もかからない。
 *
 * vite.config.ts を使わないのは、PWA の設定などテストに要らないものを読ませないため。
 * `@/` の置き場所だけは同じにする
 */
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'jsdom',
    // テストごとに、偽物の関数が呼ばれた記録を消す（偽物の中身はそのまま）
    clearMocks: true,
  },
});
