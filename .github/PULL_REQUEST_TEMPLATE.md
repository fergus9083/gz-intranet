## Summary / 摘要

<!-- What and why. 改了什么、为什么。 -->

## Changes / 改动

-

## Evidence / 证据

<!-- Commands and output, before/after. 命令与输出，前后对比。 -->

```text
$ npm run build && npm run check:dist && npm test
```

## Docs / 文档

- [ ] Updated the affected README / `docs/` / runbook / 已更新相关文档
- [ ] No doc change needed (explain why) / 不需要改文档（说明原因）

## Checklist / 检查

- [ ] `npm run build` passes / 通过
- [ ] `npm run check:dist` is clean / 干净
- [ ] `npm test` passes / 通过
- [ ] `bash -n deploy/scripts/*.sh` and `sandbox-test.sh` pass if deploy scripts changed / 部署脚本有改动时通过
- [ ] No secrets, private data, logs, `dist/` or `node_modules/` in the diff / diff 中无密钥、私有数据、日志、构建产物或依赖
- [ ] Linked issue (if any) / 已关联 issue（如有）
