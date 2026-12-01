# 收摊前一小时

[在线试玩](https://remixjc.github.io/night-market-hour/)

手机优先的夜市经营小游戏。用浏览器打开 `index.html`，或者在项目目录运行 `python3 -m http.server 8000` 后访问 `http://localhost:8000`。

每晚营业三轮。先备货挂牌，再看散客走到摊前自动下单。每轮可临场改价一次，团单到摊后由你决定接不接。收摊看三轮总账，重开会换一套天气和客流。

`index.html` 包含完整游戏和画面，可以单独发给朋友下载后用浏览器打开。需要可直接点击的公网链接时，也可以把这一文件放到静态网站托管。

运行 `node --test tests/market.test.cjs` 可检查定价、团单及结算规则。

界面约定与验收记录见 [设计规范](docs/design-spec.md)。
