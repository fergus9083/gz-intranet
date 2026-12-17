#!/usr/bin/env python3
"""把任意目录下的 HTML 文件匿名发布成一个临时网页，手机可直接查看。

用法:
    python3 publish-html.py <目录> [标题]

原理: 调用 Netlify Drop 的匿名 API（/drop/token -> /drop -> 上传文件 -> 等待 ready），
整站以原始 HTML 渲染，而不是发截图。临时站点约 1 小时后失效。
"""
import hashlib
import json
import pathlib
import sys
import tempfile
import time
import urllib.error
import urllib.request

BASE = 'https://api.netlify.com/api/v1'
REFERRER_HEADERS = {
    'Referer': 'https://app.netlify.com/',
    'Origin': 'https://app.netlify.com',
}


def request(url, method='GET', body=None, headers=None):
    h = dict(REFERRER_HEADERS)
    h.update(headers or {})
    data = None
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode('utf-8')
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = resp.read()
            try:
                return json.loads(raw)
            except (ValueError, UnicodeDecodeError):
                return raw.decode(errors='replace')
    except urllib.error.HTTPError as e:
        raise RuntimeError(f'{method} {url} -> HTTP {e.code}: {e.read().decode(errors="replace")[:300]}')


def build_index(names, title):
    cards = '\n'.join(
        f'<a class="card" href="{n}"><b>{pathlib.Path(n).stem}</b><span>{n}</span></a>'
        for n in names
    )
    return f'''<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<style>
body{{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;max-width:640px;margin:0 auto;padding:32px 20px;background:#0d1117;color:#e6edf3;line-height:1.7}}
h1{{font-size:22px;margin:0 0 8px}} p.sub{{color:#8b949e;margin:0 0 28px}}
a.card{{display:block;padding:18px 20px;margin:12px 0;border:1px solid #30363d;border-radius:10px;color:#e6edf3;text-decoration:none}}
a.card:hover{{border-color:#58a6ff;background:#161b22}}
a.card b{{color:#58a6ff;font-size:17px}} a.card span{{display:block;color:#8b949e;font-size:14px;margin-top:4px}}
</style>
<h1>{title}</h1>
<p class="sub">官方交付 HTML 原件，点击直接打开</p>
{cards}
'''


def main():
    if len(sys.argv) < 2:
        raise SystemExit('用法: python3 publish-html.py <目录> [标题]')
    src = pathlib.Path(sys.argv[1]).expanduser().resolve()
    if not src.is_dir():
        raise SystemExit(f'目录不存在: {src}')
    title = sys.argv[2] if len(sys.argv) > 2 else 'HTML 预览'

    html_files = sorted(p for p in src.glob('*.html') if p.is_file())
    if not html_files:
        raise SystemExit(f'目录里没有 .html 文件: {src}')

    with tempfile.TemporaryDirectory(prefix='netlify-drop-') as tmp:
        out = pathlib.Path(tmp)
        (out / 'index.html').write_text(build_index([p.name for p in html_files], title), encoding='utf-8')
        for p in html_files:
            (out / p.name).write_bytes(p.read_bytes())

        files = {f.name: f.read_bytes() for f in out.iterdir() if f.is_file()}
        digest = {'/' + k: hashlib.sha1(v).hexdigest() for k, v in files.items()}

        token = request(BASE + '/drop/token', 'POST')['token']
        # created_via='cli' 避免 Netlify 给匿名站点加默认密码
        deploy = request(BASE + '/drop', 'POST', {
            'files': digest, 'token': token, 'created_via': 'cli',
        }, {'Content-Type': 'application/json'})

        required = set(deploy.get('required') or [])
        for name, content in files.items():
            if digest['/' + name] not in required:
                continue
            request(
                f"{BASE}/deploys/{deploy['deploy_id']}/files/{name}", 'PUT', content,
                {'Content-Type': 'application/octet-stream', 'Authorization': 'Bearer ' + token},
            )

        for _ in range(90):
            state = request(
                f"{BASE}/deploys/{deploy['deploy_id']}",
                headers={'Authorization': 'Bearer ' + token},
            ).get('state')
            if state == 'ready':
                break
            if state in ('error', 'rejected'):
                raise RuntimeError(f'部署失败: {state}')
            time.sleep(2)
        else:
            raise RuntimeError('部署超时')

        print('URL: https://' + deploy['subdomain'] + '.netlify.app/')
        print('有效期: 约 1 小时（匿名站点未认领会被删除）')
        print('认领链接: https://app.netlify.com/drop/' + deploy['subdomain'] + '#drop_token=' + token)


if __name__ == '__main__':
    main()
