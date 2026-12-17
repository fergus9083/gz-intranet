# AI 兜底回写操作说明（软件追踪系统 / S4）

## 1. 何时走 AI 兜底

`judge.py` 的确定性规则（立项书 4.2）只认两类硬信号：

- 主仓 `anomalyco/opencode` 出现**非 prerelease** 的 `v2.6.0` 或更高版本；
- 且 `anomalyco/opencode-rune` 发布**非 `dev-*` 标签**或 `stable.json` 上线。

当规则**无法判定**——典型是"稳定版是否已开始灰度"这类非标准信号，例如主仓只有 `v2.6.0-rc.1` 这类预发布、Rune 只有 `v2.6.0-beta.1` 这类非 dev 但含预发布标记的标签、`stable.json` 已上线却没有明确稳定标签——`judge.py` 会输出 `result = ai_research`，并：

- 推送一条「判定存疑，需 AI 兜底」告警（每次检查都推送的原则不变）；
- 在本机自动化/日志里把该软件标为待处理（`status.json` 暂记「查询失败」，`evidence` 含灰度原因）。

此时由**发起人安排的本机 AI 深度调研**，把确定结论按本说明回写 gz 数据文件。规则能判定时**不要**走本流程。

> 自动判定与回写都只产出结论数据，**不下载安装包、不改手机 Bark 设置、不生成新凭证**。

## 2. 回写前：取证并记录判定时间

打开以下来源交叉核验，留存**证据链接**与**判定时间**（Asia/Shanghai，ISO 带时区，如 `2026-12-14T09:00:00+08:00`）：

1. 主仓 Releases：<https://github.com/anomalyco/opencode/releases>
2. 主仓 Tags：<https://github.com/anomalyco/opencode/tags>
3. Rune Releases / Tags：<https://github.com/anomalyco/opencode-rune/releases>
4. Rune `stable.json`：<https://api.github.com/repos/anomalyco/opencode-rune/contents/stable.json>（200 = 上线，404 = 未上线）
5. 灰度 PR `anomalyco/opencode#70557`（正文 "Hold merge until v2.6.0 Rune rollout begins."，5% → 100%）：<https://github.com/anomalyco/opencode/pull/70557>
6. 官方发布口径 `docs/releasing.md`（"dev is the only desktop channel."）：<https://github.com/anomalyco/opencode-rune/blob/main/docs/releasing.md>

判定结论必须落到三类之一：`已发布` / `未发布` / `查询失败`。灰度但未正式发布应记 `未发布` 并在摘要里说明灰度信号；不要凭单一信号下"已发布"结论。

## 3. 回写命令（证据链接 + 判定时间 + 原子写入）

先在本机准备结论 JSON（**只含结论与证据，绝不含 token、私钥或任何凭证**）：

```bash
cat > /tmp/ai_result.json <<'JSON'
{
  "software": "OpenCode Rune（桌面端）",
  "result": "已发布",
  "version": "v2.6.0",
  "link": "https://github.com/anomalyco/opencode-rune/releases/tag/v2.6.0",
  "evidence": "主仓出现非 prerelease v2.6.0（tags 交叉核验一致）；Rune 标签 v2.6.0 非 dev-*；stable.json 200",
  "evidence_links": [
    "https://github.com/anomalyco/opencode/releases/tag/v2.6.0",
    "https://github.com/anomalyco/opencode-rune/releases/tag/v2.6.0",
    "https://github.com/anomalyco/opencode/pull/70557"
  ],
  "judge_time": "2026-12-14T09:00:00+08:00",
  "mark_done": true
}
JSON
```

通过 `judge.py writeback` 原子回写（临时文件 + `os.replace`，不污染真实数据目录以外的文件）：

```bash
# 把结论 JSON 经 stdin 送入 gz 上的 judge.py；不会把凭证写入文件、仓库或对话
cat /tmp/ai_result.json | ssh <host> \
  'python3 /var/www/html/deploy/software-tracker/judge.py writeback --data-dir /home/<user>/software-tracker'
```

`writeback` 会：

- 校验必填字段，并拒绝任何疑似凭证格式的内容（GitHub token 样式前缀、私钥头、推送 API 直连地址等）；
- 把 `evidence_links` 与 `judge_time` 并入 `history.json` 的 `evidence`，按时间倒序追加一条；
- 同步更新 `status.json` 对应软件（已发布→已命中 / 未发布→追踪中 / 查询失败→查询失败）；
- 追加 `监控执行日志.md`（权限 600）；
- `result=已发布` 且 `mark_done=true` 时，把 `config.json` 该软件标 `done`（原子写，权限 600）。

若结论为 `未发布`（灰度但尚未正式发布），把 `result` 改 `未发布`、`mark_done` 改 `false` 即可；软件继续保持 `active`，下次 cron 照常检查。

回写后复核：

```bash
ssh <host> 'python3 -c "import json;print(json.load(open(\"/home/<user>/software-tracker/history.json\"))[0])"'
ssh <host> 'ls -l /home/<user>/software-tracker/'
# config.json、监控执行日志.md 应为 600；status.json、history.json 应为 644
```

## 4. 边界与安全

- `config.json` / `监控执行日志.md` 权限 600，且 nginx 显式 deny（返回 403）；只有 `status.json` / `history.json` 可被前端只读访问。
- 回写结论经 `ssh` 送达，但**不把 token 写进 JSON、日志、网页、仓库**；Bark 凭证只由 `/home/<user>/bark-notify/notify.sh` 从 gz 600 文件读取。
- `writeback` 不会替你推送；若回写前那轮已推送「判定存疑」告警，则不重复推送。需要补推时仍由 `notify.sh` 完成。
- `gz` 自带 `python3`（Ubuntu 26.10）；若某台机器 `python3` 不可用，可把 `check.sh` 的 `ST_TRACKER_PYTHON` 指向现成的 Python 3 运行时（本引擎只用标准库）。

## 5. 三分支 / 四向量演练（隔离数据，不污染真实 history.json）

`judge.py` 支持用 fixture 替代线上数据源、用临时目录替代真实数据目录，便于在不碰 gz 真实数据的前提下演练：

```bash
# 4 个判定向量自测（立项书 7.1），应输出 4/4 PASS
python3 deploy/software-tracker/judge.py selftest

# 三分支演练：准备 fixture（示例）
cat > /tmp/st-fixture-published.json <<'JSON'
{
  "anomalyco/opencode": {
    "releases": [{"tag_name": "v2.6.0", "prerelease": false, "draft": false}],
    "tags": [{"name": "v2.6.0"}]
  },
  "anomalyco/opencode-rune": {
    "releases": [{"tag_name": "v1.0.0"}],
    "tags": [{"name": "v0.0.0-dev-610"}, {"name": "v1.0.0"}],
    "stable_json": {"status": 404, "body": ""},
    "pr_70557": {"state": "open"}
  }
}
JSON
# 用隔离目录跑完整四步；把 fixture 里的 releases/tags 换成 dev-* / 加 __fail__ 分别演练「未发布」「查询失败」
mkdir -p /tmp/st-drill
cp deploy/software-tracker/config.sample.json /tmp/st-drill/config.json
ST_TRACKER_DATA_DIR=/tmp/st-drill ST_TRACKER_SOURCES=/tmp/st-fixture-published.json \
  bash deploy/software-tracker/check.sh
cat /tmp/st-drill/status.json /tmp/st-drill/history.json
```

`__fail__` 字段可模拟数据源失败，例如 `"__fail__": ["main_releases"]` → 判定「查询失败」并推送告警。演练目录用 `/tmp` 隔离，真实 `history.json` 不受影响。
