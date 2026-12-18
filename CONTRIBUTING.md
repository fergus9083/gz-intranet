# Contributing
# 贡献指南

**English.** This is a personal intranet project, but issues and small pull requests are welcome. Keep changes focused, run the gates below, and never commit credentials, private data or build output.

**中文。** 这是个人内网项目，但欢迎 issue 与小范围 PR。改动保持聚焦，跑完下面的门禁，绝不提交凭据、私有数据或构建产物。

## Setup / 环境

```bash
npm ci
npm run dev -- --port 4321 --host 127.0.0.1
```

Node ≥ 22.23.4. Use npm; the repo commits `package-lock.json`.
Node ≥ 22.23.4。使用 npm；仓库提交了 `package-lock.json`。

## Before opening a PR / 提交 PR 前

先读 [`README.md` 的「Design constraints / 设计规范」](README.md#design-constraints--设计规范任何改动都必须遵守)：那是本仓库设计规范的唯一权威入口，适用于所有人和所有 AI，不限于 `/gohead` 流水线。改样式/视觉/导航前尤其要读。

本地提交前门禁已启用：`.githooks/pre-commit` 会在 commit 时跑 build + `check:dist` + test + 密钥扫描，不依赖是否读过本节。临时关闭用 `git config --unset core.hooksPath`，恢复用 `git config core.hooksPath .githooks`。

```bash
npm run build
npm run check:dist
npm test
bash -n deploy/scripts/*.sh
bash deploy/scripts/sandbox-test.sh
```

- Keep the build output clean: no inline `<style>` / bare `<script>` / `on*=` / `style=` / `javascript:` / external URLs. 保持产物干净。
- Adding a tool: follow `docs/how-to-add-a-tool.md` and `docs/standards/base/tool-metadata.md`. 接入工具请按文档。
- Docs: update the affected README / `docs/` / runbook in the same PR. 同一 PR 内更新相关文档。
- Never commit `.env`, keys, tokens, real user data, logs, `dist/` or `node_modules/`. 不要提交密钥、真实数据、日志、构建产物或依赖。

## Commits and PRs / 提交与 PR

- One logical change per commit; imperative subject, e.g. `fix(deploy): reject symlinked DIST_DIR`. 一个提交一件事；祈使句主题。
- Describe what changed, why, and the evidence (commands / output). 说明改了什么、为什么、证据。
- Use the PR template. Link the issue if there is one. 使用 PR 模板，关联 issue。

## Reporting / 报告问题

Use GitHub issues (bug report or feature request template). Do not paste secrets, tokens, private data or full server configs; redact them.
用 GitHub issue（bug / feature 模板）。不要粘贴密钥、token、私有数据或完整服务器配置，先脱敏。
