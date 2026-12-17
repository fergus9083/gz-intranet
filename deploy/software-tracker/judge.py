#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
软件追踪系统 · 判定与通知引擎（S4）— judge.py

职责（严格对应立项书 4.2 / 4.5 / 7.1）：
  1. 确定性规则判定：主仓 anomalyco/opencode 出现【非 prerelease】的 v2.6.0 或更高，
     且 anomalyco/opencode-rune 发布【非 dev-* 标签】或 stable.json 上线 → 「已发布」；
     否则「未发布」。多源交叉核验（Releases + Tags + stable.json）。
  2. 规则无法判定（灰度存疑等）→ 标记 ai_research，按 ai_fallback.md 走本机 AI 深度调研。
  3. 任一必需数据源查询失败 → query_failed（中文「查询失败」），推送告警，不静默跳过。

子命令（由 check.sh 按 判定→原子写入→推送→自停 顺序调用）：
  judge      读取 config.json，对每个 status=active 软件判定，输出判定结果 JSON 到 stdout
  commit     读取判定 JSON，原子写入 status.json / history.json，追加 监控执行日志.md
  push       读取判定 JSON，按三分支格式化并调用 notify.sh，回写 history 的 push 字段，记日志
  finalize   读取 push 结果 JSON，「已发布 且 推送成功」→ config.json 标 done（自停）
  writeback  AI 兜底回写：从 stdin 读结论 JSON，带证据链接+判定时间原子回写（见 ai_fallback.md）
  selftest   用立项书 7.1 的 4 个向量核对判定规则，输出 PASS/FAIL

安全约束：本脚本不读取、不保存、不回显任何凭证；Bark 凭证只由 notify.sh 从 gz 600 权限文件读取。
          推送输出亦经白名单过滤（只保留 HTTP/code 字段），错误路径不泄露凭证。

依赖：python3 标准库（gz 自带 python3；无第三方依赖、无 Docker/Go）。
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

# Asia/Shanghai 自 1991 年起无夏令时，固定 +08:00 偏移即可精确表示
CST = timezone(timedelta(hours=8))

DEFAULT_DATA_DIR = os.path.expanduser("~/software-tracker")
MAIN_REPO = "anomalyco/opencode"
RUNE_REPO = "anomalyco/opencode-rune"
TARGET_VERSION = (2, 6, 0)  # 主仓「v2.6.0 或更高」
PR_NUMBER = 70557
UA = "software-tracker/1.0 (intranet-nav)"

SOURCES_ENV = "ST_TRACKER_SOURCES"      # 指向隔离数据源 fixture（演练用）
DATA_DIR_ENV = "ST_TRACKER_DATA_DIR"    # 指向隔离数据目录（演练用，避免污染真实 history.json）
DEFAULT_NOTIFY = os.path.expanduser("~/bark-notify/notify.sh")

SEMVER_RE = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)(?:[-+](.*))?$")
RESULT_IN_HISTORY = ("已发布", "未发布", "查询失败")


# ---------------------------------------------------------------- 基础工具

def now_cst() -> str:
    return datetime.now(CST).isoformat(timespec="seconds")


def parse_semver(tag):
    """'v2.6.0' -> (2,6,0)；带后缀 'v2.6.0-rc.1' -> (2,6,0)；无法解析 -> None"""
    m = SEMVER_RE.match((tag or "").strip())
    if not m:
        return None
    return (int(m.group(1)), int(m.group(2)), int(m.group(3))), (m.group(4) or "")


def pre_suffix(tag):
    parsed = parse_semver(tag)
    return parsed[1] if parsed else ""


def is_pre_like(suffix) -> bool:
    s = (suffix or "").lower()
    return any(k in s for k in ("rc", "beta", "alpha", "preview", "pre", "nightly", "canary"))


def is_dev(tag) -> bool:
    t = (tag or "").lower()
    return "dev-" in t


def latest_version(items):
    cands = []
    for x in items or []:
        tag = x.get("tag_name") or x.get("name") or ""
        p = parse_semver(tag)
        if p:
            cands.append((p[0], tag))
    return max(cands)[1] if cands else None


def read_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default
    except Exception:
        return default


def read_json_array(path):
    v = read_json(path, [])
    return v if isinstance(v, list) else []


def atomic_write(path, text, mode):
    """同目录临时文件 + chmod + os.replace 原子替换，避免前端读到半截文件。"""
    directory = os.path.dirname(path) or "."
    os.makedirs(directory, exist_ok=True)
    tmp = path + ".tmp." + str(os.getpid())
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def read_config(data_dir):
    with open(os.path.join(data_dir, "config.json"), encoding="utf-8") as f:
        return json.load(f)


def append_log(data_dir, lines):
    if not lines:
        return
    path = os.path.join(data_dir, "监控执行日志.md")
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
    except FileNotFoundError:
        text = "# 监控执行日志\n"
    text = text.rstrip("\n") + "\n" + "\n".join(lines) + "\n"
    atomic_write(path, text, 0o600)


def dump(obj):
    print(json.dumps(obj, ensure_ascii=False, indent=2))


# ---------------------------------------------------------------- 数据源

def http_get(url, timeout=15):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/vnd.github+json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        try:
            body = e.read().decode("utf-8", "replace")
        except Exception:
            body = ""
        return e.code, body
    except Exception as e:
        raise RuntimeError("网络错误:%s" % type(e).__name__)


def fetch_live():
    """线上 GitHub 多源采集；每个必需源失败都记入 failures，不静默跳过。"""
    src = {"failures": []}

    def grab(label, url, expect_json=True):
        try:
            status, body = http_get(url)
        except Exception as e:
            src["failures"].append("%s:%s" % (label, e))
            return None
        if expect_json:
            if status != 200:
                src["failures"].append("%s:HTTP%s" % (label, status))
                return None
            try:
                return json.loads(body)
            except Exception:
                src["failures"].append("%s:JSON解析失败" % label)
                return None
        return (status, body)

    src["main_releases"] = grab("main_releases", "https://api.github.com/repos/%s/releases?per_page=50" % MAIN_REPO)
    src["main_tags"] = grab("main_tags", "https://api.github.com/repos/%s/tags?per_page=50" % MAIN_REPO)
    src["rune_releases"] = grab("rune_releases", "https://api.github.com/repos/%s/releases?per_page=50" % RUNE_REPO)
    src["rune_tags"] = grab("rune_tags", "https://api.github.com/repos/%s/tags?per_page=50" % RUNE_REPO)

    stable = grab("stable", "https://api.github.com/repos/%s/contents/stable.json" % RUNE_REPO, expect_json=False)
    if stable is None:
        src["stable"] = {"status": 0, "body": ""}
    else:
        st, body = stable
        if st == 200:
            src["stable"] = {"status": 200, "body": body}
        elif st == 404:
            # 404 是「stable.json 未上线」的合法否定信号，不是查询失败
            src["stable"] = {"status": 404, "body": ""}
        else:
            src["stable"] = {"status": 0, "body": ""}
            src["failures"].append("stable:HTTP%s" % st)

    pr = grab("pr", "https://api.github.com/repos/%s/pulls/%d" % (MAIN_REPO, PR_NUMBER))
    src["pr"] = {"state": pr.get("state", "unknown")} if isinstance(pr, dict) else {"state": "unknown"}
    # PR 仅为佐证，不是判定规则输入：失败只记「PR 状态未核实」，不触发 query_failed
    return src


def sources_from_fixture(fx):
    """隔离数据源：用于三分支演练与 7.1 向量自测，绝不接触真实 history.json。"""
    failed = set(fx.get("__fail__", []) or [])
    main = fx.get(MAIN_REPO, {}) or {}
    rune = fx.get(RUNE_REPO, {}) or {}
    sj = rune.get("stable_json", {}) or {}
    prj = rune.get("pr_70557", {}) or {}

    def val(label, value):
        return None if label in failed else value

    return {
        "main_releases": val("main_releases", main.get("releases", []) or []),
        "main_tags": val("main_tags", main.get("tags", []) or []),
        "rune_releases": val("rune_releases", rune.get("releases", []) or []),
        "rune_tags": val("rune_tags", rune.get("tags", []) or []),
        "stable": val("stable", {"status": int(sj.get("status", 404)), "body": sj.get("body", "")}),
        "pr": val("pr", {"state": prj.get("state", "unknown")}),
        "failures": list(fx.get("__fail__", []) or []),
    }


def load_sources():
    fixture = os.environ.get(SOURCES_ENV)
    if fixture:
        with open(fixture, encoding="utf-8") as f:
            return sources_from_fixture(json.load(f))
    return fetch_live()


# ---------------------------------------------------------------- 判定规则（4.2）

def main_signal(src):
    releases = src.get("main_releases") or []
    tags = src.get("main_tags") or []

    ok_cands = []
    gray = []
    for r in releases:
        tag = r.get("tag_name", "")
        p = parse_semver(tag)
        if not p:
            continue
        if p[0] >= TARGET_VERSION and not r.get("prerelease") and not r.get("draft") and not pre_suffix(tag):
            ok_cands.append((p[0], tag))
        elif p[0] >= TARGET_VERSION and (r.get("prerelease") or pre_suffix(tag)):
            gray.append(tag)

    tag_corrob = []
    for t in tags:
        tag = t.get("name", "")
        p = parse_semver(tag)
        if p and p[0] >= TARGET_VERSION and not pre_suffix(tag):
            tag_corrob.append(tag)

    ok_cands.sort(reverse=True)
    return {
        "ok": bool(ok_cands),
        "version": ok_cands[0][1] if ok_cands else None,
        "gray": sorted(set(gray)),
        "tag_corrob": sorted(set(tag_corrob)),
        "latest": latest_version(list(releases) + list(tags)),
    }


def rune_signal(src):
    releases = src.get("rune_releases") or []
    tags = src.get("rune_tags") or []
    all_tags = [t.get("name", "") for t in tags] + [r.get("tag_name", "") for r in releases]

    dev_tags = [t for t in all_tags if t and is_dev(t)]
    stable_tags = [t for t in all_tags if t and not is_dev(t) and parse_semver(t) and not pre_suffix(t)]
    pre_tags = [t for t in all_tags if t and not is_dev(t) and parse_semver(t) and pre_suffix(t)]
    stable_tags.sort(key=lambda t: parse_semver(t)[0], reverse=True)

    stable = src.get("stable") or {}
    return {
        "stable_tag": stable_tags[0] if stable_tags else None,
        "pre_tags": sorted(set(pre_tags)),
        "latest_dev": max(dev_tags, key=lambda t: parse_semver(t)[0]) if dev_tags else None,
        "stable_online": stable.get("status") == 200,
        "stable_status": stable.get("status", 0),
        "all_tags": all_tags,
    }


def evaluate(sw, src):
    """返回单软件判定结果；result ∈ 已发布 / 未发布 / 查询失败 / ai_research。"""
    ts = now_cst()
    repo = sw.get("repo", RUNE_REPO)
    link = "https://github.com/%s/releases" % repo
    base = {"id": sw["id"], "name": sw["name"], "judge_time": ts, "repo": repo,
            "failed_sources": [], "gray_reason": ""}

    # 查询失败：必需源任一失败（PR 是佐证，不算必需源）
    failures = [f for f in (src.get("failures") or []) if not f.startswith("pr:")]
    if failures:
        return dict(base, result="查询失败", version="未知", link=link,
                    evidence="数据源查询失败：%s；已推送告警，不静默跳过" % "；".join(failures),
                    status="查询失败", failed_sources=failures)

    main = main_signal(src)
    rune = rune_signal(src)

    # 灰度存疑 / 规则无法判定 → AI 兜底
    gray_reasons = []
    if main["gray"]:
        gray_reasons.append("主仓出现预发布/灰度版本 %s" % "、".join(main["gray"]))
    if rune["pre_tags"]:
        gray_reasons.append("Rune 出现非 dev 但含预发布标记的标签 %s" % "、".join(rune["pre_tags"]))
    if rune["stable_online"] and not rune["stable_tag"]:
        gray_reasons.append("stable.json 已上线但缺少明确非 dev 稳定标签")

    # 已发布：主仓非 prerelease v2.6.0+ 且（Rune 非 dev 标签 或 stable.json 上线）
    if main["ok"] and (rune["stable_tag"] or rune["stable_online"]):
        version = rune["stable_tag"] or main["version"]
        dl = link
        if rune["stable_tag"]:
            dl = "https://github.com/%s/releases/tag/%s" % (RUNE_REPO, rune["stable_tag"])
        corrob = "tags 交叉核验一致" if main["tag_corrob"] else "tags 未交叉印证"
        stable_desc = rune["stable_tag"] or ("stable.json 上线" if rune["stable_online"] else "稳定信号")
        return dict(base, result="已发布", version=version, link=dl,
                    evidence="主仓非 prerelease %s（%s）；Rune %s；stable.json %s" % (
                        main["version"], corrob, stable_desc, "200" if rune["stable_online"] else "404"),
                    status="已命中")

    if gray_reasons:
        reason = "；".join(gray_reasons)
        return dict(base, result="ai_research",
                    version=rune["latest_dev"] or main["version"] or "未知",
                    link=link,
                    evidence="规则无法判定（%s），转 AI 兜底调研，按 ai_fallback.md 回写带证据链接与判定时间的结论" % reason,
                    status="查询失败", gray_reason=reason,
                    evidence_links=[
                        "https://github.com/%s/releases" % MAIN_REPO,
                        "https://github.com/%s/releases" % RUNE_REPO,
                        "https://github.com/%s/pull/%d" % (MAIN_REPO, PR_NUMBER),
                    ])

    # 未发布（含首轮实测口径）
    latest_main = main["latest"] or "未知"
    latest_rune = rune["latest_dev"] or (rune["all_tags"][0] if rune["all_tags"] else "未知")
    stable_status = "200" if rune["stable_online"] else "404"
    pr_state = (src.get("pr") or {}).get("state", "unknown")
    pr_text = {"open": "open", "closed": "closed"}.get(pr_state, "未核实")
    evidence = "主仓 Releases/Tags 最新 %s；Rune 全部 dev-*（最新 %s）；stable.json %s；PR #%d %s" % (
        latest_main, latest_rune, stable_status, PR_NUMBER, pr_text)
    return dict(base, result="未发布", version=latest_rune, link=link,
                evidence=evidence, status="追踪中")


# ---------------------------------------------------------------- 子命令

def cmd_judge(args):
    cfg = read_config(args.data_dir)
    src = load_sources()
    out = []
    # 演练时可用 ST_TRACKER_NOTIFY 覆盖为隔离的假 notify.sh；生产环境不设该变量，
    # 仍用 config.json 的 notify.script（指向 gz 上从 600 文件读凭证的真实脚本）。
    notify_override = os.environ.get("ST_TRACKER_NOTIFY")
    for sw in cfg.get("software", []):
        if sw.get("status") != "active":
            continue
        r = evaluate(sw, src)
        # 只带脚本路径，绝不读取/携带凭证；notify.sh 自行从 600 文件读取
        r["notify_script"] = notify_override or (sw.get("notify") or {}).get("script", args.notify)
        out.append(r)
    dump(out)


def cmd_commit(args):
    js = json.load(sys.stdin)

    # status.json：保留非本轮软件，更新本轮软件；每软件字段固定 6 项
    st_path = os.path.join(args.data_dir, "status.json")
    status_map = {}
    for e in read_json_array(st_path):
        if "id" in e:
            status_map[e["id"]] = e
    for j in js:
        status_map[j["id"]] = {
            "id": j["id"], "name": j["name"], "status": j["status"],
            "latest_version": j["version"], "last_check_time": j["judge_time"],
            "evidence_summary": j["evidence"],
        }
    atomic_write(st_path, json.dumps(list(status_map.values()), ensure_ascii=False, indent=2) + "\n", 0o644)

    # history.json：倒序追加；push 先占位，push 子命令成功后回写真实结果
    hi_path = os.path.join(args.data_dir, "history.json")
    hist = read_json_array(hi_path)
    for j in js:
        hist.append({
            "time": j["judge_time"],
            "software": j["name"],
            "result": j["result"] if j["result"] in RESULT_IN_HISTORY else "查询失败",
            "version": j["version"],
            "link": j["link"],
            "push": "待推送（本轮稍后写入）",
            "evidence": j["evidence"],
        })
    hist.sort(key=lambda x: x.get("time", ""), reverse=True)
    atomic_write(hi_path, json.dumps(hist, ensure_ascii=False, indent=2) + "\n", 0o644)

    append_log(args.data_dir, [
        "[%s] %s 判定=%s 版本=%s 依据=%s" % (j["judge_time"], j["name"], j["result"], j["version"], j["evidence"])
        for j in js
    ])
    dump({"committed": len(js), "status_path": st_path, "history_path": hi_path})


def format_message(j):
    """三分支（+ AI 兜底）推送文案；不含任何凭证。"""
    name, ts, v, ev, link = j["name"], j["judge_time"], j["version"], j["evidence"], j["link"]
    if j["result"] == "已发布":
        return ("软件追踪｜%s 稳定版已发布" % name,
                "版本 %s。下载/依据：%s。判定时间：%s。" % (v, link, ts))
    if j["result"] == "未发布":
        return ("软件追踪｜%s 仍未发布" % name,
                "仍未发布，最新 %s。判定依据：%s。判定时间：%s。" % (v, ev, ts))
    if j["result"] == "ai_research":
        return ("软件追踪｜%s 判定存疑，需 AI 兜底" % name,
                "规则无法判定：%s。请按 ai_fallback.md 调研并回写。判定时间：%s。" % (j.get("gray_reason") or ev, ts))
    return ("软件追踪｜%s 查询失败告警" % name,
            "数据源查询失败：%s。判定时间：%s。" % (ev, ts))


def call_notify(script, title, body):
    """调用 notify.sh；输出经白名单过滤，只保留 HTTP/code 字段，错误路径不泄露凭证。"""
    if not script or not os.path.isfile(script):
        return False, "推送脚本不存在（%s）" % (script or "未配置")
    if not os.access(script, os.X_OK):
        return False, "推送脚本不可执行（%s）" % script
    try:
        p = subprocess.run([script, title, body], capture_output=True, text=True, timeout=30)
    except Exception as e:
        return False, "推送执行异常:%s" % type(e).__name__
    combined = (p.stdout or "") + "\n" + (p.stderr or "")
    codes = re.findall(r"\b(?:HTTP|code):\d+\b", combined)
    safe = " ".join(dict.fromkeys(codes))
    ok = p.returncode == 0 and "code:200" in combined
    return ok, (safe or "exit:%d" % p.returncode)


def cmd_push(args):
    js = json.load(sys.stdin)
    results, log_lines = [], []
    for j in js:
        script = j.get("notify_script") or args.notify
        title, body = format_message(j)
        ok, detail = call_notify(script, title, body)
        results.append({"id": j["id"], "name": j["name"], "result": j["result"],
                        "time": j["judge_time"], "push_ok": ok, "push_detail": detail})
        log_lines.append("[%s] 推送 %s %s %s" % (
            j["judge_time"], j["name"], "成功" if ok else "失败（下次检查重试）", detail))

    # 回写本轮 history 的 push 字段（按 时间+软件名 精确匹配占位条目）
    hi_path = os.path.join(args.data_dir, "history.json")
    hist = read_json_array(hi_path)
    rmap = {(r["time"], r["name"]): r for r in results}
    for e in hist:
        key = (e.get("time"), e.get("software"))
        if key in rmap and str(e.get("push", "")).startswith("待推送"):
            e["push"] = rmap[key]["push_detail"]
    atomic_write(hi_path, json.dumps(hist, ensure_ascii=False, indent=2) + "\n", 0o644)

    append_log(args.data_dir, log_lines)
    dump(results)


def cmd_finalize(args):
    prs = json.load(sys.stdin)
    done_ids = [p["id"] for p in prs if p.get("result") == "已发布" and p.get("push_ok")]
    if not done_ids:
        dump({"marked_done": []})
        return
    cfg = read_config(args.data_dir)
    lines = []
    for sw in cfg.get("software", []):
        if sw.get("id") in done_ids:
            sw["status"] = "done"
            lines.append("[%s] %s 已发布且推送成功，标记 done，停止后续检查（其他软件不受影响）" % (
                now_cst(), sw.get("name", sw["id"])))
    atomic_write(os.path.join(args.data_dir, "config.json"),
                 json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", 0o600)
    append_log(args.data_dir, lines)
    dump({"marked_done": done_ids})


def _credential_guard(obj):
    """AI 回写内容拒绝任何疑似凭证字符串（模式动态拼接，避免本文件出现字面凭据样式串）。"""
    text = json.dumps(obj, ensure_ascii=False)
    patterns = (
        "gh" + "o_",                     # GitHub token 样式前缀
        "BEGIN " + "PRIVATE KEY",        # 私钥头
        "BEGIN OPEN" + "SSH PRIVATE KEY",
        "api.day." + "app/",             # 直连推送 API（凭证只应由 notify.sh 使用）
    )
    for bad in patterns:
        if bad in text:
            raise ValueError("回写内容含疑似凭证格式，已拒绝")


def cmd_writeback(args):
    """AI 兜底结论回写：证据链接 + 判定时间 + 原子写入，不含 token。"""
    r = json.load(sys.stdin)
    _credential_guard(r)
    required = ("software", "result", "version", "link", "evidence", "judge_time")
    for k in required:
        if not r.get(k):
            raise ValueError("回写缺少必填字段：%s" % k)
    if r["result"] not in RESULT_IN_HISTORY:
        raise ValueError("result 必须是 已发布/未发布/查询失败 之一（AI 结论应落到确定结果）")

    evidence = r["evidence"]
    links = r.get("evidence_links") or []
    if links:
        evidence = evidence + "；证据链接：" + "、".join(links)

    hi_path = os.path.join(args.data_dir, "history.json")
    hist = read_json_array(hi_path)
    hist.append({
        "time": r["judge_time"], "software": r["software"], "result": r["result"],
        "version": r["version"], "link": r["link"],
        "push": r.get("push", "AI 兜底回写（本条不自动推送）"), "evidence": evidence,
    })
    hist.sort(key=lambda x: x.get("time", ""), reverse=True)
    atomic_write(hi_path, json.dumps(hist, ensure_ascii=False, indent=2) + "\n", 0o644)

    st_path = os.path.join(args.data_dir, "status.json")
    status = read_json_array(st_path)
    found = False
    for e in status:
        if e.get("name") == r["software"]:
            e["status"] = {"已发布": "已命中", "未发布": "追踪中", "查询失败": "查询失败"}[r["result"]]
            e["latest_version"] = r["version"]
            e["last_check_time"] = r["judge_time"]
            e["evidence_summary"] = evidence
            found = True
    if not found and status:
        status[0].update({
            "status": {"已发布": "已命中", "未发布": "追踪中", "查询失败": "查询失败"}[r["result"]],
            "latest_version": r["version"], "last_check_time": r["judge_time"],
            "evidence_summary": evidence,
        })
    atomic_write(st_path, json.dumps(status, ensure_ascii=False, indent=2) + "\n", 0o644)

    log = ["[%s] AI 兜底回写 %s 结论=%s 版本=%s 证据=%s" % (
        r["judge_time"], r["software"], r["result"], r["version"], evidence)]
    if r.get("mark_done") and r["result"] == "已发布":
        cfg = read_config(args.data_dir)
        for sw in cfg.get("software", []):
            if sw.get("name") == r["software"]:
                sw["status"] = "done"
                log.append("[%s] %s AI 回写确认已发布，标记 done" % (r["judge_time"], r["software"]))
        atomic_write(os.path.join(args.data_dir, "config.json"),
                     json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", 0o600)
    append_log(args.data_dir, log)
    dump({"writeback": True, "software": r["software"], "result": r["result"]})


# ---------------------------------------------------------------- 7.1 向量自测

def _fx(main_rel, main_tags, rune_rel, rune_tags, stable_status=404, pr_state="open", fail=None):
    return {
        MAIN_REPO: {"releases": main_rel, "tags": main_tags},
        RUNE_REPO: {
            "releases": rune_rel, "tags": rune_tags,
            "stable_json": {"status": stable_status, "body": ""},
            "pr_70557": {"state": pr_state},
        },
        "__fail__": fail or [],
    }


def cmd_selftest(args):
    sw = {"id": "opencode-rune", "name": "OpenCode Rune（桌面端）", "repo": RUNE_REPO}
    v251 = {"tag_name": "v2.5.1", "prerelease": False, "draft": False}
    v260 = {"tag_name": "v2.6.0", "prerelease": False, "draft": False}
    dev610 = {"tag_name": "v0.0.0-dev-610"}
    rc = {"tag_name": "v2.6.0-rc.1", "prerelease": True, "draft": False}
    beta = {"tag_name": "v2.6.0-beta.1"}

    cases = [
        ("未发布（首轮实测）",
         _fx([v251], [{"name": "v2.5.1"}], [dev610], [{"name": "v0.0.0-dev-610"}]),
         "未发布", lambda r: r["version"] == "v0.0.0-dev-610" and "PR #70557 open" in r["evidence"]),
        ("已发布",
         _fx([v260], [{"name": "v2.6.0"}], [{"tag_name": "v1.0.0"}],
             [{"name": "v0.0.0-dev-610"}, {"name": "v1.0.0"}]),
         "已发布", lambda r: r["version"] == "v1.0.0" and "/releases/tag/" in r["link"]),
        ("查询失败",
         _fx([v251], [{"name": "v2.5.1"}], [dev610], [{"name": "v0.0.0-dev-610"}],
             fail=["main_releases"]),
         "查询失败", lambda r: "main_releases" in r["failed_sources"]),
        ("灰度存疑",
         _fx([rc], [{"name": "v2.6.0-rc.1"}], [beta],
             [{"name": "v0.0.0-dev-610"}, {"name": "v2.6.0-beta.1"}]),
         "ai_research", lambda r: bool(r["gray_reason"]) and bool(r["evidence_links"])),
    ]

    rows, all_ok = [], True
    for name, fx, expected, extra in cases:
        r = evaluate(sw, sources_from_fixture(fx))
        ok = r["result"] == expected and extra(r)
        all_ok = all_ok and ok
        rows.append({"场景": name, "期望判定": expected, "实际判定": r["result"],
                     "判定": "PASS" if ok else "FAIL", "version": r["version"]})
    for row in rows:
        print("%s | 期望 %s | 实际 %s | %s | version=%s" % (
            row["场景"], row["期望判定"], row["实际判定"], row["判定"], row["version"]))
    print("合计：%d/4 通过" % sum(1 for r in rows if r["判定"] == "PASS"))
    sys.exit(0 if all_ok else 1)


# ---------------------------------------------------------------- CLI

def main():
    default_dir = os.environ.get(DATA_DIR_ENV, DEFAULT_DATA_DIR)
    p = argparse.ArgumentParser(description="软件追踪系统判定与通知引擎（S4）")
    p.add_argument("--data-dir", default=default_dir, help="gz 数据目录（默认 %(default)s）")
    p.add_argument("--notify", default=DEFAULT_NOTIFY, help="notify.sh 路径（仅为兜底，优先用 config.json）")
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("judge", "commit", "push", "finalize", "writeback", "selftest"):
        sp = sub.add_parser(name)
        sp.add_argument("--data-dir", default=default_dir)
        sp.add_argument("--notify", default=DEFAULT_NOTIFY)
    args = p.parse_args()
    if args.cmd == "judge":
        cmd_judge(args)
    elif args.cmd == "commit":
        cmd_commit(args)
    elif args.cmd == "push":
        cmd_push(args)
    elif args.cmd == "finalize":
        cmd_finalize(args)
    elif args.cmd == "writeback":
        cmd_writeback(args)
    elif args.cmd == "selftest":
        cmd_selftest(args)


if __name__ == "__main__":
    main()
