# 成品实测与复跑

本记录针对完整的 [游戏页面](../game/index.html) 和 [复验页面](replay.html)。Windows x64 上运行本机安装的 Google Chrome 159.0.8154.113 与 Microsoft Edge 159.0.4402.78，无头模式，Node.js v22.22.2，playwright-core 1.57.0。浏览器上下文均断网，加载本地文件；页面未发出 HTTP 或 HTTPS 请求。日志首行使用 UTC 时间。

| 方式 | Chrome | Edge | 结果 |
| --- | --- | --- | --- |
| 正常刷新、切换标签和整局演示 | [原始输出](evidence/chrome-live.log) | [原始输出](evidence/msedge-live.log) | 两端均收到浏览器产生的可信失焦事件，停住后须手动继续。固定输入第 4387 帧满分 5400，3 盾 |
| 受控刷新、键鼠、多点触控、回放及导出 | [原始输出](evidence/chrome.log) | [原始输出](evidence/msedge.log) | 低刷新通关与正常刷新一致，15 份 CSV 全部逐字节相等 |
| 纯逻辑双跑与表格核对 | [Node 原始输出](evidence/node.log) | 同一逻辑模块 | 15/15，单轮 5891 行，另验小数同刻和帧内终局截断 |

第一组使用真实的 requestAnimationFrame，先以方向键移动，再打开另一标签并切回。在关闭自动化框架的强制聚焦后，检查浏览器发出的 blur 事件为可信事件。重新加载后静音播放完整演示。两次采样用时分别约 73.23、73.13 秒，日志中的波次采样约每 200 毫秒一次，采样帧可能稍晚于实际换波帧。

第二组只控制游戏绘制回调收到的时间戳，以便复查指定帧、暂停或长卡顿。引擎、输入、状态和 Canvas 绘制仍为成品代码。这里还主动派发一次失焦事件，和第一组的浏览器真实切换分开核验。触屏用桌面浏览器模拟移动视口及多点触控事件，未在实体手机上测试。截图均为浏览器页面直接输出，未拼接或重画。音效检查涵盖开关状态和脚本执行，未进行实体扬声器听测。

## 对照截图

| 场景 | Chrome | Edge |
| --- | --- | --- |
| 桌面开局 | [标题](evidence/chrome-title.png) | [标题](evidence/msedge-title.png) |
| 左移并连射 | [实战](evidence/chrome-action.png) | [实战](evidence/msedge-action.png) |
| 命中与漏过 | [+100](evidence/chrome-hit.png) · [−1](evidence/chrome-leak.png) | [+100](evidence/msedge-hit.png) · [−1](evidence/msedge-leak.png) |
| 暂停与失守 | [暂停](evidence/chrome-pause.png) · [失守](evidence/chrome-lost.png) | [暂停](evidence/msedge-pause.png) · [失守](evidence/msedge-lost.png) |
| 第三波和通关 | [第三波](evidence/chrome-wave3.png) · [结算](evidence/chrome-win.png) | [第三波](evidence/msedge-wave3.png) · [结算](evidence/msedge-win.png) |
| 390×844 | [封面](evidence/chrome-touch-title.png) · [两指](evidence/chrome-touch-fire.png) | [封面](evidence/msedge-touch-title.png) · [两指](evidence/msedge-touch-fire.png) |
| 短屏及横屏 | [320](evidence/chrome-view-320.png) · [740](evidence/chrome-view-740.png) · [844](evidence/chrome-view-844.png) | [320](evidence/msedge-view-320.png) · [740](evidence/msedge-view-740.png) · [844](evidence/msedge-view-844.png) |
| 逆序目标 | [R05](evidence/chrome-R05.png) | [R05](evidence/msedge-R05.png) |

## 复跑命令

双击游戏和回放页即可人工复验，不依赖以下工具。若要复跑脚本，请从题包根目录使用 PowerShell。以下命令的日志、截图和依赖均放到包外，避免覆盖交付证据。只读检查仅需 Node.js 22。

```powershell
node review/integrity.cjs
node review/verify.js
```

完整浏览器自动化还需已安装 Chrome、Edge 和 playwright-core。准备测试工具时可以联网。若已安装到独立路径，可直接把 NODE_PATH 指向其 node_modules 目录。实际运行页面均处于离线模式。

```powershell
$qa = Join-Path (Split-Path -Parent (Get-Location).Path) 'orbit-retest'
New-Item -ItemType Directory -Path $qa -Force | Out-Null
npm.cmd install --prefix $qa --no-save --ignore-scripts --no-audit --no-fund playwright-core@1.57.0
$env:NODE_PATH = Join-Path $qa 'node_modules'
node review/verify.js | Tee-Object -FilePath (Join-Path $qa 'node.log')
foreach ($channel in 'chrome','msedge') {
  node review/browser.cjs $channel $qa | Tee-Object -FilePath (Join-Path $qa "$channel.log")
  if ($LASTEXITCODE) { throw '页面复验未通过' }
  node review/browser.cjs $channel $qa --live | Tee-Object -FilePath (Join-Path $qa "$channel-live.log")
  if ($LASTEXITCODE) { throw '整局回放未通过' }
}
```

运行结果以进程退出码和日志中的断言为准。不同显示缩放、系统字体、浏览器补丁版或系统负载会影响截图和实时时长，画面无需逐像素相等。确定性判据以逻辑轨迹、分值、护盾、事件顺序及 CSV 为准。
