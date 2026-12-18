# 真机 reduced-motion / GPU 验证清单（可执行，未执行）

> **状态：未执行 / 待真机。** 本环境只有 headless Chrome（CDP 模拟媒体特性、`--disable-gpu`），没有 iOS/Android 真机、没有系统级「减少动态效果」开关、也没有真机 GPU 合成帧率采集能力。本清单是给有设备的一方（S5 / 用户）照着跑的验证计划，**不记任何「通过」结论**。

## 0. 已有本地证据（仅供参考，不能替代真机）

- `docs/visual-verification-concert-tracker.md` §5：CDP `Emulation.setEmulatedMedia(prefers-reduced-motion: reduce)` 下 `animation:none`、定格值、档位属性与截图（`ct-1440-reduced.png`、`ct-375-reduced.png`）。
- 同文档 §7.3：headless `--disable-gpu`、两处辉光动画同时运行时 2 秒 rAF 采样 119 帧、平均间隔 16.67 ms、`>32ms` 帧 0、`>50ms` 帧 0；原文已明确标记为真机 GPU 项 `blocked:<需真机性能实测>`。
- 本目录 `axe-findings.md`：自动规则 0 violations；这不能证明动效在真机上按预期降级。

## 1. 准备（执行前逐项打勾）

- [ ] 记录设备信息：型号、OS 版本、浏览器与版本、屏幕刷新率（60/120Hz）、是否 Tailnet 内网。
- [ ] 确认待测 URL：`https://<server-hostname>:8443/concert-tracker/`（证书有效期至 2027-03-13，之前可用）或 `http://<server-ip>/concert-tracker/`；若已切到「只用 80」方案则统一用 80。
- [ ] 确认页面数据正常加载：`#ct-last-update` 显示「最后更新：…」而非「尚未加载/错误条」。
- [ ] 确认页面在普通模式下动效确实在跑：双轨光带流动、临近开票卡片 `::before` 呼吸（否则本测试无意义）。
- [ ] 准备录屏与日志存放位置（不入库的本地临时目录即可）。

## 2. Part A — 系统级 reduced-motion 开关走查

### 2.1 打开系统开关

| 设备 | 操作路径 | 备注 |
| --- | --- | --- |
| iPhone（iOS Safari） | 设置 → 辅助功能 → 动态效果 → **减弱动态效果 = 开** | 需在系统设置里改，不是网页/DevTools 模拟 |
| Android（Chrome） | 设置 → 辅助功能 → **移除动画 = 开**；为更严格可再在开发者选项把「窗口动画缩放/过渡动画缩放/动画程序时长缩放」都设为 0 | 两种都要各测一次更稳 |
| macOS Chrome（桌面对照） | 系统设置 → 辅助功能 → 显示 → **减弱动态效果 = 开** | 用于交叉对照，不替代手机 |

### 2.2 每步判定（开=reduce，关=normal，两种状态都要看）

| 步骤 | 操作 | 通过标准 |
| --- | --- | --- |
| A1 | reduce 开，打开页面，静置 5 秒观察双轨 | 光带 `background-position` 不再流动；画面静止（无呼吸、无位移） |
| A2 | reduce 开，观察临近开票倒计时卡片 | 卡片 `::before` 光晕不呼吸、尺寸/透明度恒定；倒计时数字仍完整可读 |
| A3 | reduce 开，hover/focus 卡片与按钮 | 无 `transform: translateY(-2px)`、无 transition；边框/焦点变化可以是即时切换但不能有动画 |
| A4 | reduce 开，对比内容完整性 | 与普通模式相比：标题、双轨、卡片、未披露、变更流水、图表内容不丢失、不被硬切断（信息等价） |
| A5 | reduce 开，Tab/触摸键盘走查 | 每个可聚焦元素有可见 `:focus-visible` 环（`outline: 2px solid var(--accent)`、offset 2px）；无裸 `outline:none` |
| A6 | reduce 开，375px 宽度 | 无横向滚动；触控目标 ≥44px；倒计时文案整词可见（既有「票」换行观察项复核） |
| A7 | 关闭系统开关刷新 | 动效恢复：光带重新流动、光晕重新呼吸；证明开关真正生效而非页面本身坏了 |

### 2.3 证据要求

每种设备、每个开关状态至少：1 张视口截图 + 1 段 5 秒录屏；记录 A1–A7 逐项结论（通过/不通过/不适用）与异常截图。任一项不通过即判该设备 reduced-motion **不通过**，记具体现象与复现步骤。

## 3. Part B — 真机 GPU 合成帧率复核

> 只测 reduce **关**（动效全开）的状态；目标是验证 `blur(17px)/drop-shadow(17px)` 多层辉光与 `background-position` 动画在真机 GPU 合成下不掉帧。

### 3.1 采集方式（任选其一，优先①）

1. **iOS Safari**：Mac 上 Safari → 开发 → 选 iPhone 页面 → **时间线（Timelines）**，录制 3–5 秒页面动画与滚动；同时看「核心动画/合成」帧。
2. **Android Chrome**：`chrome://inspect` 连设备 → DevTools **Performance** 面板录制 3–5 秒，勾选 GPU 轨道；或设备「开发者选项 → 显示 GPU 渲染/Show FPS」叠加层读数。
3. **页面内 rAF 采样**（可作为量化补充，在页面控制台执行）：

```js
window.__frames = [];
let last = performance.now();
(function tick(t) {
  window.__frames.push(t - last);
  last = t;
  if (window.__frames.length < 180) requestAnimationFrame(tick); // 约 3 秒@60Hz
})(last);
// 结束后：
// const f = window.__frames.slice(1).sort((a,b)=>a-b);
// console.log({n:f.length, avg:f.reduce((a,b)=>a+b,0)/f.length, p95:f[Math.floor(f.length*0.95)], max:f[f.length-1], jank32:f.filter(x=>x>32).length, jank50:f.filter(x=>x>50).length});
```

### 3.2 通过标准

| 指标 | 60Hz 设备 | 120Hz 设备 | 说明 |
| --- | --- | --- | --- |
| 平均帧间隔 | ≤ 17 ms（≈≥58 fps） | ≤ 9 ms（按 120Hz 换算） | 动画持续运行 3 秒以上 |
| P95 帧间隔 | ≤ 25 ms | ≤ 13 ms | 允许少量调度抖动 |
| `>32ms` 帧数 | 0 | 0 | 与本地既有判据一致 |
| `>50ms` 帧数 | 0 | 0 | 长帧即判失败 |
| 交互期 | 滚动/切换卡片/切换视图无明显卡顿 | 同左 | 录屏人工确认 |
| 资源 | 无内存持续攀升、无合成层爆炸 | 同左 | DevLayers/图层计数观察 |

判定：全部满足才记 **通过**；任一长帧或平均不达标记 **不通过**，附设备型号、OS/浏览器版本、刷新率、原始帧日志与录屏。不要用 headless `--disable-gpu` 的数字顶替真机结果。

## 4. 结果回填模板（执行后再填，当前留空）

| 设备 / OS / 浏览器 | 刷新率 | reduced-motion A1–A7 | GPU 平均/P95/长帧 | 判定 | 证据路径 |
| --- | --- | --- | --- | --- | --- |
| iPhone / iOS __ / Safari __ | __ | 待测 | 待测 | 待真机 | 待测 |
| Android / __ / Chrome __ | __ | 待测 | 待测 | 待真机 | 待测 |
| macOS Chrome（对照） | __ | 待测 | 待测 | 待真机 | 待测 |
