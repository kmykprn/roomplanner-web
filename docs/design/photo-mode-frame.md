# 写真モード：拡大・縮小（設計）

要件は [docs/requirements/photo-mode-frame.md](../requirements/photo-mode-frame.md)。
全体の方針（main／screens／components／core の分担、名前の付け方、部品の分け方）は
[photo-mode-empty.md](photo-mode-empty.md) の「目指す構成」と同じ。

## components/ をフォルダで分ける

components/ がこの作業で 6 ファイルになり、「どこでも使う部品」と「写真モードの部品」に分かれるので、フォルダを切る。

```
components/
├── common/                  # どこでも使う部品
│   ├── menuSheet.ts         #   下から出るメニュー（components/ の直下から移す）
│   ├── subScreen.ts         #   調整の画面の枠（ui/ から移す）
│   └── sliderRow.ts         #   バー（ui/ から移す）
└── photo/                   # 写真モードの部品
    ├── backgroundPickGuide.ts   # 背景を選ぶ案内（components/ の直下から移す）
    ├── backgroundEditMenu.ts    # ［⋯］（components/ の直下から移す）
    └── photoFramePanel.ts       # 拡大・縮小の画面（新規。ui/framePanel.ts から）
```

- `components/ui/` という名前は使わない（今ある `src/ui/` と紛らわしい）
- 写真モードのほかの部品は `components/photo/`、家具のページの部品は `components/furniture/` に置く（寸法・家具を隠す範囲は 2026-12-03 に外した）
- 移すだけのファイルは中身を変えない。読み込み先と、テスト（`tests/unit/`）の読み込み先を書き換える

## ファイル構造

```
src/
├── main.ts                      # 編集画面から受け取った拡大・縮小の画面を、下のパネルへ渡す
├── screens/
│   └── editorScreen.ts          # 拡大・縮小のぶんを足す
├── components/
│   ├── common/                  # 上のとおり
│   └── photo/
│       └── photoFramePanel.ts   # 新規
├── core/
│   └── photoView.ts             # バーの位置と倍率の換算を移す
└── ui/
    ├── framePanel.ts            # 削除
    ├── subScreen.ts             # 削除（components/common/ へ）
    ├── sliderRow.ts             # 削除（components/common/ へ）
    ├── photoPanel.ts            # 拡大・縮小の画面は自分で作らず、受け取って並べる
    └── bottomSheet.ts           # 受け取った画面を photoPanel へ渡すだけ
```

## 各ファイルでやること

### components/photo/photoFramePanel.ts（拡大・縮小の画面の見た目だけ）

- 調整の画面の枠（subScreen）に、見出し「拡大・縮小」、説明文、倍率のバー（1倍のボタン付き）、「初期値に戻す」を入れる
- 外から呼べる操作
  - `show()` … 画面を出す
  - `hide()` … 画面を隠す
  - `setSliderPosition(position)` … バーを指定の位置にする（0〜1000）
- 作るときに受け取る処理
  - `onBack`：‹ 戻る
  - `onDone`：保存
  - `onReset`：初期値に戻す
  - `onSliderInput(position)`：バーを動かした
  - `oneScalePosition()`：倍率 1 のバーの位置（「1倍」のボタンが戻す先。画面と写真の縦横比で変わるので、そのつど聞く）
- 背景の状態も見え方も見に行かない。作った直後は隠れている

### screens/editorScreen.ts（足すぶん）

- 拡大・縮小の画面を作り、`framePanel` として外へ渡す（下のパネルは main.ts の中の bottomSheet が作っているため）
- 拡大・縮小の画面に入っているか（`isFramingPhoto`）の変化を受けて、出す・隠すを命じる
  - 入った瞬間に、そのときの見え方を控える。出るときに控えを捨てる
  - 出ている間は、見え方が変わるたびに、バーを今の倍率の位置にする
- 受け取った操作に応じて core を呼ぶ
  - 保存：`setFramingPhoto(false)`
  - ‹ 戻る：控えた見え方に戻し（`setPhotoView`）、`setFramingPhoto(false)`
  - 初期値に戻す：`setPhotoView(DEFAULT_PHOTO_VIEW)`
  - バー：位置を倍率に換算して `setPhotoView`（見ている場所の中心はそのまま）

### core/photoView.ts（足すぶん）

- `sliderToScale(position)` / `scaleToSlider(scale)` … バーの位置（0〜1000）と倍率の換算。今の `ui/framePanel.ts` にある計算をそのまま移す
  - 倍率の下限〜上限を、バーの左端〜右端に掛け算で対応させる
  - 範囲の外の倍率は、バーの端に収める
- 計算だけなので、単体テストで確かめる

### ui/photoPanel.ts・ui/bottomSheet.ts・main.ts

- `photoPanel` は拡大・縮小の画面を自分で作らず、作るときに受け取って並べる（設計した時点では寸法と家具を隠す範囲を自分で作っていた。2026-12-03 に外した）
- `bottomSheet` は受け取った画面を `photoPanel` へ渡すだけ
- `main.ts` は、編集画面の `framePanel` を `bottomSheet` に渡す

## 今回は変えないもの

- 1 本指で写真をずらす操作（`interaction/photoPan.ts`）のつなぎは、main.ts のまま。指の操作のつなぎ方は、写真モードの指の操作をまとめるときに考える
- 2 本指で寄る操作（`interaction/photoZoom.ts`）は、この画面に限らず効くので、この作業の対象外
- 「拡大・縮小の画面の間は家具を動かせない」は、main.ts の家具のドラッグ・上下のつまみの条件のまま

## 作りの方針

- 部品は言われたときだけ自分の表示を変え、全体を描き直さない（CLAUDE.md の「触りたいオブジェクトを直接触る」方針）
- 背景の状態の入れ物は、背景と関係ない値が変わっても毎回知らせてくる。編集画面は、出す・隠すが前回と同じなら何もしない

## テスト

- 画面の要素の名前（`sub`、`edit__title`、`slider-row` など）とボタンの文言は、Playwright のテストで使われているので変えない
- バーの換算（core/photoView）、画面の部品、編集画面の出し分けと操作は Vitest で確かめる
- Playwright に残すのは、画面の配置や見た目、複数の部品をまたぐ流れ（［⋯］→ 拡大・縮小 → 下のパネルが戻る、1 本指でずらす、「1倍」のボタン）
