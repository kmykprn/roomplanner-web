# 写真モード：［⋯］のメニュー（設計）

要件は [docs/requirements/photo-mode-menu.md](../requirements/photo-mode-menu.md)。
全体の方針（main／screens／components／core の分担、名前の付け方、部品の分け方）は
[photo-mode-empty.md](photo-mode-empty.md) の「目指す構成」と同じ。

## ファイル構造

```
src/
├── main.ts                    # ［⋯］を作る行を消す（編集画面が作る）。全画面の切り替えを編集画面に伝える
├── style.css                  # 「全画面なら［⋯］を隠す」を消す
├── screens/
│   └── editorScreen.ts        # ［⋯］のぶんを足す
├── components/
│   ├── backgroundPickGuide.ts
│   ├── backgroundEditMenu.ts  # 新規：［⋯］のボタンと、背景の編集メニュー
│   └── menuSheet.ts           # 新規：下から出るメニュー（ui/photoMenu.ts の createMenu を移す）
├── core/
│   └── photoState.ts          # そのまま
└── ui/
    ├── photoMenu.ts           # 削除（上の 2 つに分かれる）
    └── scenePage.ts           # 下から出るメニューの読み込み先を変えるだけ
```

## 各ファイルでやること

### components/menuSheet.ts（下から出るメニュー）

- 今の `ui/photoMenu.ts` の `createMenu` を、中身を変えずに移す
- ホームのタイルの ⋯（`ui/scenePage.ts`）でも使っているので、［⋯］専用ではない共通の部品にする
  （「同じ物が複数か所で要るなら切り出す」。今は 2 か所）
- 項目（アイコン・文言・押したときの処理・赤い文字にするか）を受け取って作る
- 外から呼べるのは「開く」「閉じる」
- 項目を押すと、閉じてから、その項目の処理を呼ぶ。外（暗くした所）を押すと閉じる

### components/backgroundEditMenu.ts（［⋯］のボタンと背景の編集メニュー）

- ［⋯］のボタンと、5 つの項目を持つメニュー（menuSheet を使う）を作る
- 外から呼べる操作は 2 つだけ
  - ［⋯］を出す
  - ［⋯］を隠す（開いていればメニューも閉じる）
- 作るときに受け取る処理（項目ごとに 1 つ）
  - `onChangeBackground`：背景の画像を変更
  - `onFrame`：拡大・縮小
  - `onScale`：寸法
  - `onMask`：家具を隠す範囲
  - `onRemoveBackground`：背景の画像を外す
- 背景の状態もモードも見に行かない。作った直後は隠れている

### screens/editorScreen.ts（足すぶん）

- `backgroundMenuShownFor` … ［⋯］を出すかの判断（画面に触らない小さな関数）
  - 写真モードで、背景が「写真あり」で、拡大・縮小・寸法・家具を隠す範囲のどれの画面にも入っておらず、全画面でないときだけ「出す」。ほかは「隠す」
  - 今の `ui/photoMenu.ts` の `render` の条件に、「全画面でない」を足したもの（全画面は今 style.css で隠している。下の「全画面」を参照）
- `setFullscreen` … 全画面になった・やめたことを受け取る（main.ts の全画面ボタンから呼ばれる）
- 背景の状態・モード・全画面の変化を受けて、［⋯］に「出す／隠す」を命じる。前回と同じ指示なら何もしない（案内と同じ）
- 5 つの項目に渡す処理
  - 背景の画像を変更：今ある `pickBackgroundPhoto`
  - 拡大・縮小：`setFramingPhoto(true)`
  - 寸法：`setScaling(true)`
  - 家具を隠す範囲：`setMasking(true)`
  - 背景の画像を外す：`clearBackground`
- 案内と同じく、［⋯］も編集画面が作って 3D の絵の上に置く（案内のあとに置く。重なりの順番を今と同じにするため）

### main.ts

- ［⋯］を作って置いている行を消す（編集画面が作る）
- `pickBackgroundPhoto` を［⋯］に渡すのも編集画面の中で済むので、main.ts から編集画面の外へ出す必要はなくなる
- 全画面ボタンが押されたときの処理（今ある、家具の選択を外す・写真の収め方を変える）に、編集画面の `setFullscreen` を呼ぶ 1 行を足す

### style.css

- `#app.is-full .photo-menu`（全画面なら［⋯］を隠す）を消す。見出しと下のパネルを隠す決まりは残す

### ui/scenePage.ts

- `createMenu` の読み込み先を `components/menuSheet.ts` に変える。ほかは変えない

## 作りの方針

- 部品は「出す／隠す」を言われたときだけ自分の表示を変え、全体を描き直さない（CLAUDE.md の「触りたいオブジェクトを直接触る」方針）
- 背景の状態の入れ物は、背景と関係ない値が変わっても毎回知らせてくる。編集画面の判断は、前回と同じ指示なら何もしない作りにする

## 全画面

全画面の状態は［⋯］専用ではなく、編集画面全体で使っている。

| 使っている所 | 全画面のときにすること | 書いてある場所 |
|---|---|---|
| 見出し・下のパネル | 隠す | style.css |
| ［⋯］ | 隠す | style.css → **今回 editorScreen の判断へ移す** |
| 写真の余白 | 黒ではなくアプリの地の色にする | style.css |
| 全画面ボタン | 位置を少し上げる | style.css |
| 3D の絵 | 写真を切り落とさず全体を収める | main.ts |
| 選んでいる家具 | 選択を外す | main.ts |
| 家具のドラッグ・上下のつまみ | 動かせなくする | main.ts |

- 今回は［⋯］のぶんだけを編集画面へ移す。［⋯］を出す条件が判断の関数 1 つにそろい、単体テストで全画面のときも確かめられる
- 見出しと下のパネルは style.css で隠すままなので、全画面の隠し方は 2 通りになる
- 残りは、部品の地図の「全画面表示」に取り組むときに、全画面ボタンごと編集画面へまとめる

## テスト

- 画面の要素の名前（`photo-menu`、`photo-menu__button`、`bg-menu`、`bg-menu__item` など）は、Playwright のテスト 7 ファイルで使われているので、変えずに残す
- `tests/unit/photoMenu.test.ts`（「背景の画像を変更」が受け取った処理を呼ぶ）は、新しい部品（backgroundEditMenu）のテストに書き直す
- 今の動きを確かめるテスト（`tests/photoMenu.spec.ts` など）が、要件のどこまでを確かめているかを先に見て、足りなければ作り替えの前に足す（全画面で［⋯］が隠れることを含む）

## 今回はやらないこと

- 調整の 3 画面（拡大・縮小、寸法、家具を隠す範囲）の中身。それぞれ別の状態として取り組む
- 「背景の画像を外す」の前に確かめる（今は確かめずにすぐ外す。要件を変えることになるので、別に決める）
