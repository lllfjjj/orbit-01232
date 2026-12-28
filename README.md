# 回收站最后一班岗

**ORBIT 01232　｜　Visual Coding · 太空射击网页游戏 · 中等**

驾驶「拾光号」拦截三波碎片。一枚漏网就损失一格护盾。守到交班，看看能否把 54 枚全部收齐。

![标题画面](review/evidence/chrome-title.png)

## 试玩

下载完整目录并解压，双击 **[game/index.html](game/index.html)**。桌面 Chrome 和 Edge 均可断网运行，无需安装或构建。GitHub 的源码预览不会运行网页，需先下载到本地。

- **← / →** 移动，**空格** 连射，**P** 暂停或继续，**R** 重开。触屏支持边移动边射击。
- 先看一局可点「观看演示」。玩完后可回放自己的操作。[启动与操作说明](game/README.md)
- 想知道为什么一束脉冲只打中后录入的碎片，打开 **[回放台 R05](review/replay.html#R05)**，点 −1 与 +1 比较前后。

![实战截图](review/evidence/msedge-action.png)

## 给出题人和验收者

| 内容 | 入口 |
| --- | --- |
| 两轮模拟委托 | [brief.md](brief.md) |
| 独立输入 | [说明](input/README.md) · [回收艇草图](input/skiff.svg) · [三波生成表](input/waves.csv) |
| 参考成品 | [游戏](game/index.html) · [原生源码](game/) |
| 验收与证据 | [逐项是非表](review/rubric.md) · [浏览器实测](review/RUNS.md) · [回放说明](review/REPLAY.md) · [按步 CSV](review/data/) |
| 来源和许可 | [来源说明](SOURCES.md) · [授权](LICENSE.md) · [文件清单](source-index.csv) · [SHA-256](SHA256SUMS) |

向解题者发放时，取 `brief.md` 与整个 `input/` 即可。保留完整包用于核对参考答案。题干、图形、代码、波次和复验均为本题 AI 辅助原创。模拟委托没有取自客户聊天。固定回放为程序编排的输入，截图由实际浏览器运行产生。
