# 标准索引（docs/standards）

| ID | 一句话 | 适用阶段 | 文件 | 状态 |
|---|---|---|---|---|
| base.tool-metadata | 入口页工具卡元数据（Tool）的字段、取值与唯一来源约定 | S4 起；接入新工具时 | `docs/standards/base/tool-metadata.md` | 有效 |
| base.pointer-effects | 指针装饰特效的档位、降级、CSSOM 写入与零网络约定 | S4 起；任何带指针特效的基座页面 | `docs/standards/base/pointer-effects.md` | 有效 |
| base.scoped-token-delta | 子页「一点小区别」只覆盖已有令牌且只在子页作用域生效，不改入口页 | S4 起；任何要做视觉微差的基座子页 | `docs/standards/base/scoped-token-delta.md` | 有效 |
| base.scoped-page-theme | 子页完整视觉方向只在子页作用域定义一套令牌，不改全局、不污染入口页 | S4 起；任何要做完整视觉方向替换的基座子页 | `docs/standards/base/scoped-page-theme.md` | 有效 |

证据：指针特效的三档降级与可访问性实测见 `docs/visual-verification.md` §2–§3；工具卡数据源的消费者见 `docs/data-model.md` §1；子页完整视觉主题的首个采用者见 `design-session/brief-concert-tracker.md`（C 深空炽光）。
