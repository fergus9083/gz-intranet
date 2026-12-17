#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
用途：把一次采集结果原子写回演唱会行程数据目录中的 JSON 文件，写入前对历史记录做 180 天裁剪。
输入：stdin 上的一个 UTF-8 JSON 对象，键只允许 artists / status / history，至少包含一个。
输出：脚本同目录下的 artists.json / status.json / history.json（按需原子替换，权限 0644）。
调用方式：ssh <host> 'python3 /home/<user>/concert-tracker/commit.py' < result.json
"""

import json
import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

# 目标目录固定为脚本自身所在目录，不接受任何路径参数。
BASE_DIR = Path(__file__).resolve().parent

# 文件名白名单：键名 -> 文件名。
FILENAMES = {
    "artists": "artists.json",
    "status": "status.json",
    "history": "history.json",
}

# 每个键必须包含的列表字段。
LIST_FIELDS = {
    "artists": "artists",
    "status": "events",
    "history": "events",
}

HISTORY_KEEP_DAYS = 180


class PayloadError(Exception):
    """载荷结构不符合约定。"""


def warn(message):
    """向 stderr 打印一行警告。"""
    print("WARNING: " + message, file=sys.stderr)


def is_int(value):
    """严格判断整数（排除 bool）。"""
    return isinstance(value, int) and not isinstance(value, bool)


def read_payload():
    """从 stdin 读取并解析 UTF-8 JSON 对象。"""
    raw = sys.stdin.buffer.read()
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise PayloadError("stdin 不是合法的 UTF-8 文本：%s" % exc)
    if text.startswith("\ufeff"):
        text = text[1:]
    if not text.strip():
        raise PayloadError("stdin 为空")
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise PayloadError("stdin 不是合法的 JSON：%s" % exc)
    if not isinstance(data, dict):
        raise PayloadError("stdin 必须是一个 JSON 对象")
    return data


def validate_payload(key, payload):
    """校验单个键对应的载荷结构。"""
    if not isinstance(payload, dict):
        raise PayloadError("%s 必须是 JSON 对象" % key)
    if not is_int(payload.get("version")):
        raise PayloadError("%s.version 必须是整数" % key)
    list_field = LIST_FIELDS[key]
    if not isinstance(payload.get(list_field), list):
        raise PayloadError("%s.%s 必须是列表" % (key, list_field))


def parse_timestamp(value):
    """解析 ISO 8601 时间戳；不可解析或缺少时区时返回 None。"""
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        # 无时区信息无法与当前时间可靠比较，按不可解析处理（保留）。
        return None
    return parsed


def trim_history(history, now):
    """删除 timestamp 可解析且早于 now - 180 天的历史条目。"""
    cutoff = now - timedelta(days=HISTORY_KEEP_DAYS)
    kept = []
    for index, event in enumerate(history["events"]):
        timestamp = event.get("timestamp") if isinstance(event, dict) else None
        parsed = parse_timestamp(timestamp)
        if parsed is None:
            warn("history.events[%d] 的 timestamp 缺失或不可解析，保留该条目" % index)
            kept.append(event)
        elif parsed < cutoff:
            continue
        else:
            kept.append(event)
    history["events"] = kept


def atomic_write(target, payload):
    """同目录临时文件 + fsync + chmod 0644 + os.replace 原子写入。"""
    fd, tmp_name = tempfile.mkstemp(prefix=".tmp-", dir=str(target.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(payload, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, target)
    except BaseException:
        try:
            if tmp_path.exists():
                tmp_path.unlink()
        except OSError:
            pass
        raise


def main():
    try:
        data = read_payload()
    except PayloadError as exc:
        print("错误：%s" % exc, file=sys.stderr)
        return 1

    unknown = [key for key in data if key not in FILENAMES]
    if unknown:
        print("错误：未知键 %s（只允许 artists / status / history）" % unknown, file=sys.stderr)
        return 2
    if not data:
        print("错误：空对象，至少需要一个键（artists / status / history）", file=sys.stderr)
        return 1

    # 先校验完全部载荷，再开始写盘。
    try:
        for key in data:
            validate_payload(key, data[key])
    except PayloadError as exc:
        print("错误：%s" % exc, file=sys.stderr)
        return 1

    if "history" in data:
        trim_history(data["history"], datetime.now(timezone.utc))

    written = []
    try:
        for key in ("artists", "status", "history"):
            if key not in data:
                continue
            atomic_write(BASE_DIR / FILENAMES[key], data[key])
            written.append(FILENAMES[key])
    except OSError as exc:
        print("错误：写入失败：%s" % exc, file=sys.stderr)
        return 2

    print("OK: 已写入 %s" % ", ".join(written), file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
