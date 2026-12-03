# 写真モード：寸法（設計）

要件は [docs/requirements/photo-mode-scale.md](../requirements/photo-mode-scale.md)。
全体の方針（main／screens／components／core の分担、名前の付け方、部品の分け方）は
[photo-mode-empty.md](photo-mode-empty.md) の「目指す構成」と同じ。
分け方は [photo-mode-frame.md](photo-mode-frame.md)（拡大・縮小）にそろえる。

## 今の作りで困っていること

- `ui/scalePanel.ts` が、見た目を作るのと同時に、背景の状態を自分で見に行き、自分で出し入れしている
  - 「戻る」で戻す先の線（入ったときの線）も、この部品が持っている
  - 「保存」で計算するかどうか、計算に失敗したら閉じない、といった判断もこの部品の中にある
  - 長さの欄の値が使えるか（5〜2000 cm）の判断も、この部品の中にある
- 計算の進み具合の 1 行（`ui/measureStatus.ts`）も、背景の状態を自分で見に行っている
- そのため、どれも背景の状態の入れ物（photoState）を用意しないと確かめられず、単体テストが無い

## ファイル構造

```
src/
├── main.ts                        # 編集画面から受け取った寸法の画面を、下のパネルへ渡す
├── screens/
│   └── editorScreen.ts            # 寸法のぶんを足す
├── components/
│   └── photo/
│       ├── photoScalePanel.ts     # 寸法の画面（新規。ui/scalePanel.ts と ui/measureStatus.ts から）
│       └── scaleLineOverlay.ts    # 写真の上の線（ui/ から移す）
├── core/
│   └── scaleLine.ts               # 長さの欄の値を m に直す計算を足す
└── ui/
    ├── scalePanel.ts              # 削除
    ├── measureStatus.ts           # 削除（寸法の画面の中へ）
    ├── scaleLineOverlay.ts        # 削除（components/photo/ へ）
    ├── photoPanel.ts              # 寸法の画面は自分で作らず、受け取って並べる
    └── bottomSheet.ts             # 受け取った画面を photoPanel へ渡すだけ
```

- `scaleLineOverlay.ts` は移すだけで中身は変えない（線を描く関数と、端の画面の位置を出す関数）。読み込み先を書き換える
- 進み具合の 1 行は寸法の画面でしか使わないので、寸法の画面の部品の中に入れる

## 各ファイルでやること

### components/photo/photoScalePanel.ts（寸法の画面の見た目だけ）

- 調整の画面の枠（subScreen）に、見出し「寸法」、目的の説明、手順の説明、線の枠（線の行と［＋ 線を追加］）、進み具合の 1 行を入れる
- 外から呼べる操作
  - `show()` / `hide()` … 画面を出す・隠す
  - `setLines(rows)` … 線の行を今の線に合わせる。`rows` は次のもの
    - `lengths` … 線ごとの長さ（cm。入れていなければ null）
    - `selected` … 選んでいる線の番号
    - `canAdd` … ［＋ 線を追加］を出すか
    - `canRemove` … ［削除］を出すか
  - `showAnalyzing(startedAt)` … 「✻ 写真を解析しています…」と経過秒数を出す（秒数は部品が自分で数える）
  - `showFailed(reason)` … 計算できなかった理由を出す（`'lines'` か `'compute'`）
  - `hideStatus()` … 進み具合の 1 行を隠す
  - `setSaveState({ locked, pending })` … locked なら「戻る」と「保存」を押せなくする。pending なら「保存」を光らせる
- 作るときに受け取る処理
  - `onBack`：‹ 戻る
  - `onDone`：保存
  - `onAddLine`：＋ 線を追加
  - `onRemoveLine(index)`：削除
  - `onSelectLine(index)`：［線1］の札を押した・長さの欄を押した
  - `onLengthInput(index, text)`：長さの欄を確定した（入れた文字をそのまま渡す。使えるかは部品では決めない）
- 背景の状態も線も見に行かない。作った直後は隠れている
- 今と同じく、行は本数が変わったときだけ作り直し、打ち込んでいる欄の値は書き換えない

### screens/editorScreen.ts（足すぶん）

- 寸法の画面を作り、`scalePanel` として外へ渡す（拡大・縮小の画面と同じ）
- 判断だけの小さな関数（画面に触らない。単体テストで確かめる）
  - `scaleRowsFor(scaleLines, selectedScaleLine)` … 線の行に出すもの。長さは cm に直して丸める。線が 5 本未満なら追加を出し、2 本以上なら削除を出す
  - `scaleSaveStateFor(measure, hasUnsaved)` … 計算中なら押せなくする。計算中でなく、反映していない線があれば光らせる
- 寸法の画面に入っているか（`isScaling`）の変化を受けて、出す・隠すを命じる
  - 入った瞬間に、そのときの線を控える。出るときに控えを捨てる（今は ui/scalePanel.ts が持っている）
  - 出ている間は、線・計算の状態が変わるたびに、線の行・進み具合・保存のボタンを命じ直す。前回と同じなら命じない
- 受け取った操作に応じて core を呼ぶ
  - 保存：反映していない線があれば `measureRoom()` で計算し、計算できなければ閉じない。そのあと `setScaling(false)`
  - ‹ 戻る：控えた線に戻し（`setScaleLines`）、`setScaling(false)`
  - ＋ 線を追加：`addScaleLine()`
  - 削除：`removeScaleLine(index)`
  - 線を選ぶ：`selectScaleLine(index)`
  - 長さの欄：`lengthFromInput(text)` で m に直して `updateScaleLine(index, { length })`

### core/scaleLine.ts（足すぶん）

- `lengthFromInput(text)` … 長さの欄の文字を m に直す。空・数でない・5〜2000 cm の外なら null（その線は計算に使わない）
  - 今の `ui/scalePanel.ts` にある判断をそのまま移す
- 計算だけなので、単体テストで確かめる

### ui/photoPanel.ts・ui/bottomSheet.ts・main.ts

- `photoPanel` は寸法の画面を自分で作らず、作るときに受け取って並べる（家具を隠す範囲は今のまま自分で作る）
- `bottomSheet` は受け取った画面を `photoPanel` へ渡すだけ
- `main.ts` は、編集画面の `scalePanel` を `bottomSheet` に渡す。線を描く関数の読み込み先を書き換える

## 今回は変えないもの

- 線を写真の上に描く・寸法の画面の間は家具と影を隠す（main.ts の `applyScaling`）。描く層（`viewer.overlayLayer`）を持っているのが main.ts のため
- 1 本指で線の端を動かす操作（`interaction/scaleLineDrag.ts`）のつなぎは main.ts のまま。拡大・縮小の 1 本指と同じく、写真モードの指の操作をまとめるときに考える
- 線の状態と計算（photoState の `setScaling`・`addScaleLine`・`measureRoom` など）。寸法の画面の間だけ寄れて、出ると入る前の見え方に戻る作りも photoState のまま
  - photoState を分けるのは、写真モードの全部の状態を整理し終えてから考える

## 作りの方針

- 部品は言われたときだけ自分の表示を変え、全体を描き直さない（CLAUDE.md の「触りたいオブジェクトを直接触る」方針）
- 背景の状態の入れ物は、関係ない値（家具を動かした、など）が変わっても毎回知らせてくる。編集画面は、命じる内容が前回と同じなら何もしない

## テスト

- 画面の要素の名前（`sub`、`scale-line`、`scale-add`、`measure-status` など）、ボタンと欄の文言・読み上げ用の名前は変えない（見た目の CSS がこの名前を使っている）
- 長さの換算（core/scaleLine）、画面の部品、編集画面の判断・出し分け・操作は Vitest で確かめる
- Playwright に残すのは、main.ts のつなぎと、複数の部品をまたぐ流れ
  - ［⋯］→ 寸法 → 線が写真の上に出て、家具が隠れる → 終えると家具が戻り、見え方が入る前に戻る
  - 1 本指で線の端を動かせる
  - 長さを入れて保存すると、奥行きの直し方が決まり、端末に残る

## 追記：計測の画面の微修正（2026-12-03）

要件の変更（名前を「計測」に、説明の文を消す、端の印を小さく、通常の画面で線を表示）に合わせて足したもの。

- `components/photo/scaleLinesToggle.ts`（新規）… 写真の右下の線の表示ボタンの見た目だけ。`show()` / `hide()` / `setPressed(pressed)` と、押されたときの `onToggle`
- `screens/editorScreen.ts`
  - `scaleLinesToggleShownFor(...)` … 表示ボタンを出すか（判断だけ）
  - `scaleOverlayFor(...)` … 写真の上にどの線を描き、どれを目立たせるか（判断だけ）。main.ts の `applyScaling` が使う
  - 表示ボタンを作って 3D の絵の上に置き、状態の変化を受けて出す・隠すと押されている見た目を命じる。押されたら `setScaleLinesShown` で入れ替える
- `core/photoState.ts` … `showsScaleLines`（通常の画面でも線を出すか）と `setScaleLinesShown`。端末には残さない（persistence は書かない）
- `components/photo/scaleLineOverlay.ts` … 端の印を、真ん中を空けた十字と小さな点にする。線は十字の腕の先で止める

## 追記：線の端を動かす間の拡大鏡（2026-12-03）

- `core/loupeGeometry.ts`（新規。計算だけ）
  - `loupeSource(...)` … 端のまわりの、写真のどの範囲（写真の画素）を拡大鏡に写すか。今見えている大きさの何倍にするかから決める
  - `clipToImage(...)` … その範囲のうち写真の中にある部分と、拡大鏡のどこに描くか（写真の外を指定すると描けない端末があるため、自分で切る）
  - `loupePosition(...)` … 拡大鏡を置く位置。指の真上、上にはみ出すなら下、左右は画面の中に収める
- `components/photo/scaleLoupe.ts`（新規。見た目だけ）… `show({ left, top, image, source, direction })` / `hide()`。丸く切った小さなキャンバスに、写真の一部と、真ん中の十字・点、線の向きを描く。指の操作は通す
- `interaction/scaleLineDrag.ts` … 端を掴んだ・動かした・離したことを `onDrag` で知らせる（端の位置・もう一方の端・指の位置。離したら null）
- `main.ts` … `onDrag` を受けて、写真の画像（背景の URL から読んだもの）と上の計算で拡大鏡を出す・隠す
