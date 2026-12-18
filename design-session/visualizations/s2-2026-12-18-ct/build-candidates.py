#!/usr/bin/env python3
"""生成演唱会行程页 S2 三个候选 HTML（同骨架、同内容、不同视觉风格）。

仅用于审美看样与真实截图，不是产品实现：产出的 HTML 全部内联自包含，
无外链、无真实数据、无私有值。PNG 由 Chrome headless 渲染这两个 HTML 得到。
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent

PALETTES = {
    "a-starflow": dict(
        title="候选 A · 星轨流光",
        bg="#06060f", panel="rgba(14,15,32,.72)", text="#eef0ff", muted="#9aa0c8",
        line="rgba(150,160,255,.14)", acc1="#5ee7ff", acc2="#a07dff",
        band="linear-gradient(90deg,rgba(94,231,255,.04),rgba(94,231,255,.85) 42%,rgba(160,125,255,.9) 68%,rgba(160,125,255,.04))",
        halo="rgba(94,231,255,.28)", star="rgba(205,215,255,.92)", trail="rgba(130,185,255,.55)",
        blur="11px", weight="700", bandh="3px", glowdur="9s",
    ),
    "b-silver": dict(
        title="候选 B · 冷银克制",
        bg="#0a0c11", panel="rgba(18,22,30,.80)", text="#e8edf4", muted="#93a0b2",
        line="rgba(180,200,230,.12)", acc1="#c9d6e8", acc2="#9fb6d4",
        band="linear-gradient(90deg,rgba(201,214,232,.03),rgba(201,214,232,.55) 50%,rgba(201,214,232,.03))",
        halo="rgba(180,205,235,.18)", star="rgba(210,225,245,.55)", trail="rgba(170,195,225,.26)",
        blur="4px", weight="600", bandh="2px", glowdur="14s",
    ),
    "c-deepspace": dict(
        title="候选 C · 深空炽光",
        bg="#0a0410", panel="rgba(28,12,34,.74)", text="#fff0fb", muted="#c79ab8",
        line="rgba(255,120,180,.16)", acc1="#ff5fa2", acc2="#ffb457",
        band="linear-gradient(90deg,rgba(255,95,162,.04),rgba(255,95,162,.9) 40%,rgba(255,180,87,.95) 72%,rgba(255,180,87,.04))",
        halo="rgba(255,95,162,.30)", star="rgba(255,225,242,.96)", trail="rgba(255,140,190,.6)",
        blur="17px", weight="800", bandh="4px", glowdur="7s",
    ),
}

TPL = r"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>演唱会行程 2.0 · __TITLE__</title>
<style>
  :root{
    --bg:__BG__; --panel:__PANEL__; --text:__TEXT__; --muted:__MUTED__;
    --line:__LINE__; --a1:__ACC1__; --a2:__ACC2__; --band:__BAND__;
    --halo:__HALO__; --star:__STAR__; --trail:__TRAIL__; --blur:__BLUR__;
    --weight:__WEIGHT__; --bandh:__BANDH__; --dur:__DUR__;
    --tgrad:linear-gradient(90deg,var(--a1),var(--a2));
    --sans:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei","Helvetica Neue",Arial,sans-serif;
    --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;
  }
  *{box-sizing:border-box}
  html,body{margin:0;min-height:100%;background:var(--bg);color:var(--text);font-family:var(--sans);-webkit-font-smoothing:antialiased;overflow-x:hidden}
  .sky{position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden}
  .sky .s1,.sky .s2{position:absolute;inset:-10%}
  .sky .s1{background-image:radial-gradient(1.4px 1.4px at 12% 18%,var(--star),transparent),radial-gradient(1.2px 1.2px at 78% 12%,var(--star),transparent),radial-gradient(1px 1px at 43% 34%,var(--star),transparent),radial-gradient(1.6px 1.6px at 64% 62%,var(--star),transparent),radial-gradient(1px 1px at 24% 78%,var(--star),transparent),radial-gradient(1.3px 1.3px at 88% 84%,var(--star),transparent),radial-gradient(1px 1px at 8% 56%,var(--star),transparent),radial-gradient(1.5px 1.5px at 52% 90%,var(--star),transparent);opacity:.85}
  .sky .s2{background-image:radial-gradient(1px 1px at 33% 9%,var(--star),transparent),radial-gradient(1.8px 1.8px at 91% 46%,var(--star),transparent),radial-gradient(1px 1px at 16% 41%,var(--star),transparent),radial-gradient(1.2px 1.2px at 71% 76%,var(--star),transparent),radial-gradient(1px 1px at 47% 24%,var(--star),transparent);opacity:.4;transform:scale(1.4)}
  .sky .neb{position:absolute;width:70vmax;height:70vmax;left:-26vmax;top:-30vmax;border-radius:50%;filter:blur(90px);background:radial-gradient(closest-side,var(--halo),transparent 70%);opacity:.5}
  .sky .neb2{position:absolute;width:56vmax;height:56vmax;right:-20vmax;bottom:-24vmax;border-radius:50%;filter:blur(90px);background:radial-gradient(closest-side,var(--halo),transparent 70%);opacity:.38}
  .page{position:relative;z-index:2;max-width:1120px;margin:0 auto;padding:34px 30px 40px}
  .brand{display:flex;align-items:center;gap:10px;font-family:var(--mono);font-size:12px;letter-spacing:.18em;color:var(--muted)}
  .brand .dot{width:9px;height:9px;border-radius:50%;background:var(--a1);box-shadow:0 0 14px 3px var(--halo)}
  .brand .ver{color:var(--a2)}
  .masthead h1{font-size:clamp(30px,5vw,58px);line-height:1.04;letter-spacing:-.045em;font-weight:var(--weight);margin:14px 0 8px;overflow-wrap:anywhere;word-break:break-word}
  .masthead h1 em{font-style:normal;white-space:nowrap;background:var(--tgrad);-webkit-background-clip:text;background-clip:text;color:transparent}
  .masthead .sub{color:var(--muted);font-size:14px;margin:0 0 22px}
  .toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--panel);backdrop-filter:blur(6px)}
  .search{display:flex;align-items:center;gap:8px;flex:1 1 220px;min-width:180px;padding:9px 12px;border:1px solid var(--line);border-radius:8px;color:var(--muted);font-size:13px}
  .search b{color:var(--a1);font-weight:600}
  .chips{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
  .chip{padding:7px 12px;border:1px solid var(--line);border-radius:999px;font-size:12px;color:var(--muted)}
  .chip.on{color:var(--text);border-color:var(--a1);box-shadow:0 0 0 1px var(--halo) inset;background:var(--halo)}
  .chip.sm{padding:5px 10px;font-size:11px}
  .lab{font-family:var(--mono);font-size:10px;letter-spacing:.14em;color:var(--muted);margin-left:4px}
  .toggle{margin-left:auto;font-size:12px;color:var(--muted)}
  .toggle b{color:var(--a2)}
  .timeline{position:relative;margin:20px 0 0;padding:18px 20px 20px;border:1px solid var(--line);border-radius:12px;background:var(--panel);overflow:hidden}
  .timeline .ttl{display:flex;flex-wrap:wrap;gap:4px;justify-content:space-between;align-items:baseline;margin-bottom:6px}
  .timeline .ttl b{font-size:13px;font-weight:600;letter-spacing:.02em}
  .timeline .ttl span{font-family:var(--mono);font-size:10px;letter-spacing:.12em;color:var(--muted)}
  .axis{display:flex;justify-content:space-between;font-family:var(--mono);font-size:10px;color:var(--muted);padding:6px 2px 12px;letter-spacing:.1em}
  .trails{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .rail{position:relative;height:62px;margin:7px 0}
  .rail .track{position:absolute;left:0;right:0;top:30px;height:var(--bandh);background:var(--band);border-radius:99px;filter:drop-shadow(0 0 var(--blur) var(--halo));background-size:220% 100%;animation:flow var(--dur) linear infinite}
  @keyframes flow{from{background-position:0 0}to{background-position:-220% 0}}
  .rail .rlabel{position:absolute;left:2px;top:2px;font-family:var(--mono);font-size:10px;letter-spacing:.16em;color:var(--muted);z-index:2}
  .rail .rlabel.r2{top:auto;bottom:2px}
  .node{position:absolute;top:30px;transform:translate(-50%,-50%);z-index:3;text-align:center;white-space:nowrap}
  .node i{display:block;width:13px;height:13px;margin:0 auto 5px;border-radius:50%;background:var(--bg);border:2px solid var(--a1);box-shadow:0 0 14px 3px var(--halo)}
  .node.alt i{border-color:var(--a2);box-shadow:0 0 14px 3px var(--halo)}
  .node b{display:block;font-size:11px;font-weight:600}
  .node em{display:block;font-style:normal;font-size:10px;color:var(--muted);margin-top:1px}
  .n1{left:12%}.n2{left:44%}.n3{left:76%}.n4{left:26%}.n5{left:58%}.n6{left:90%}
  .rail.show .node i{background:var(--a2);border-color:var(--a2)}
  .now{position:absolute;left:38%;top:42px;bottom:14px;width:1px;background:linear-gradient(var(--a1),transparent);opacity:.6;z-index:1}
  .now span{position:absolute;top:-14px;left:-16px;font-family:var(--mono);font-size:9px;letter-spacing:.1em;color:var(--a1)}
  .cd{position:relative;display:flex;align-items:center;gap:22px;margin-top:20px;padding:18px 22px;border:1px solid var(--line);border-radius:12px;background:var(--panel);overflow:hidden}
  .cd .halo{position:absolute;left:-40px;top:-60px;width:200px;height:200px;border-radius:50%;background:radial-gradient(closest-side,var(--halo),transparent 70%);filter:blur(24px);animation:breathe 3.6s ease-in-out infinite}
  @keyframes breathe{0%,100%{opacity:.45;transform:scale(.92)}50%{opacity:1;transform:scale(1.12)}}
  .cd .big{position:relative;display:flex;align-items:baseline;gap:6px}
  .cd .big strong{font-size:56px;line-height:1;font-weight:var(--weight);background:var(--tgrad);-webkit-background-clip:text;background-clip:text;color:transparent}
  .cd .big span{font-size:14px;color:var(--muted)}
  .cd .info{position:relative;min-width:0}
  .cd .info .k{font-family:var(--mono);font-size:10px;letter-spacing:.18em;color:var(--a1)}
  .cd .info .t{font-size:15px;font-weight:600;margin-top:3px}
  .cd .info .d{font-size:12px;color:var(--muted);margin-top:3px;overflow-wrap:anywhere}
  .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:18px}
  .card{position:relative;padding:16px;border:1px solid var(--line);border-radius:12px;background:var(--panel);overflow:hidden}
  .card.hot{border-color:var(--a1);box-shadow:0 0 0 1px var(--halo) inset}
  .card .tag{display:inline-block;font-family:var(--mono);font-size:9px;letter-spacing:.14em;color:var(--a1)}
  .card .who{font-size:17px;font-weight:600;margin:8px 0 2px}
  .card .meta{font-size:12px;color:var(--muted)}
  .card .when{font-family:var(--mono);font-size:11px;color:var(--a2);margin-top:10px}
  .card .bar{position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--band)}
  .foot{display:flex;justify-content:space-between;gap:16px;margin-top:20px;padding-top:14px;border-top:1px solid var(--line);font-size:11px;color:var(--muted)}
  .foot b{color:var(--a1)}
  @media (prefers-reduced-motion:reduce){.rail .track,.cd .halo{animation:none}}
  @media (max-width:600px){
    .page{padding:24px 16px 30px}
    .masthead h1{font-size:24px;margin:10px 0 6px}
    .masthead .sub{font-size:12px;margin-bottom:14px}
    .toolbar{padding:12px}
    .toggle{margin-left:0}
    .timeline{padding:14px 12px}
    .axis{font-size:9px}
    .rail{height:52px}
    .rail .track{top:26px}
    .node{top:26px}
    .node b{font-size:9px}.node em{display:none}
    .n1{left:12%}.n2{left:50%}.n3{left:88%}.n4{left:30%}.n5{left:70%}.n6{display:none}
    .now{top:34px}
    .cd{gap:14px;padding:14px 16px;margin-top:14px}
    .cd .big strong{font-size:42px}
    .cd .info .t{font-size:13px}
    .cards{grid-template-columns:1fr;gap:10px;margin-top:14px}
    .card:nth-child(n+3){display:none}
    .foot{flex-direction:column;gap:6px}
  }
</style>
</head>
<body>
<div class="sky" aria-hidden="true"><div class="neb"></div><div class="neb2"></div><div class="s1"></div><div class="s2"></div></div>
<main class="page">
  <header class="masthead">
    <div class="brand"><span class="dot"></span>演唱会行程 <span class="ver">/ 2.0</span></div>
    <h1>把想看的演出，串成一条<em>星轨</em></h1>
    <p class="sub">一条双轨时间轴 · 上轨开票 / 下轨演出 · 共用同一时间刻度</p>
  </header>

  <section class="toolbar" aria-label="筛选与视图">
    <div class="search"><b>⌕</b> 搜索艺人或城市…</div>
    <div class="chips">
      <span class="chip on">全部</span><span class="chip">7 天内开票</span><span class="chip">本月</span>
      <span class="lab">地区</span><span class="chip sm on">全部</span><span class="chip sm">华北</span><span class="chip sm">华东</span><span class="chip sm">华南</span>
      <span class="toggle">视图 <b>卡片</b> / 列表</span>
    </div>
  </section>

  <section class="timeline" aria-label="双轨时间轴">
    <div class="ttl"><b>双轨时间轴</b><span>12 / 2026 — 04 / 2027　·　共用刻度</span></div>
    <div class="axis"><span>12月</span><span>01月</span><span>02月</span><span>03月</span><span>04月</span></div>
    <svg class="trails" viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true">
      <path d="M120,62 Q280,20 440,62 T760,62" fill="none" stroke="var(--trail)" stroke-width="1.4"/>
      <path d="M260,150 Q420,196 580,150 T900,150" fill="none" stroke="var(--trail)" stroke-width="1.4"/>
      <path d="M120,62 Q520,110 440,62" fill="none" stroke="var(--trail)" stroke-width="1" opacity=".5"/>
    </svg>
    <div class="rail">
      <span class="rlabel">▲ 开票 ON-SALE</span>
      <div class="track"></div>
      <span class="node n1"><i></i><b>11/20 开票</b><em>林澈 · 上海</em></span>
      <span class="node n2"><i></i><b>01/08 开票</b><em>周野 · 北京</em></span>
      <span class="node n3 alt"><i></i><b>03/12 开票</b><em>许星 · 广州</em></span>
    </div>
    <div class="rail show">
      <span class="rlabel r2">▼ 演出 SHOW</span>
      <div class="track"></div>
      <span class="node n4"><i></i><b>12/24 演出</b><em>林澈 · 上海</em></span>
      <span class="node n5"><i></i><b>02/14 演出</b><em>周野 · 北京</em></span>
      <span class="node n6"><i></i><b>04/03 演出</b><em>许星 · 广州</em></span>
    </div>
    <div class="now"><span>现在</span></div>
  </section>

  <section class="cd" aria-label="临近开票倒计时">
    <div class="halo"></div>
    <div class="big"><strong>05</strong><span>天<br>后开票</span></div>
    <div class="info"><div class="k">临近开票提醒</div><div class="t">林澈 上海站</div><div class="d">11/20 10:00 开售 · 呼吸光晕提示 · ≤7 天高亮</div></div>
  </section>

  <section class="cards" aria-label="场次卡片">
    <article class="card hot"><span class="bar"></span><span class="tag">● 即将开票</span><div class="who">林澈 · 上海站</div><div class="meta">梅赛德斯文化中心 · 已公布</div><div class="when">开票 11/20 · 演出 12/24</div></article>
    <article class="card"><span class="bar"></span><span class="tag">开票已公布</span><div class="who">周野 · 北京站</div><div class="meta">工人体育馆 · 已公布</div><div class="when">开票 01/08 · 演出 02/14</div></article>
    <article class="card"><span class="bar"></span><span class="tag">演出已公布</span><div class="who">许星 · 广州站</div><div class="meta">天河体育中心 · 已公布</div><div class="when">开票 03/12 · 演出 04/03</div></article>
  </section>

  <footer class="foot"><div>变更流水 · 最近更新 3 条　<b>查看全部</b></div><div>prefers-reduced-motion 下光带 / 呼吸全部降级为静态　·　装饰层不接指针</div></footer>
</main>
</body>
</html>
"""

REPL = {
    "__TITLE__": "title", "__BG__": "bg", "__PANEL__": "panel", "__TEXT__": "text",
    "__MUTED__": "muted", "__LINE__": "line", "__ACC1__": "acc1", "__ACC2__": "acc2",
    "__BAND__": "band", "__HALO__": "halo", "__STAR__": "star", "__TRAIL__": "trail",
    "__BLUR__": "blur", "__WEIGHT__": "weight", "__BANDH__": "bandh", "__DUR__": "glowdur",
}

for name, p in PALETTES.items():
    html = TPL
    for token, key in REPL.items():
        html = html.replace(token, p[key])
    out = HERE / f"cand-ct-{name}.html"
    out.write_text(html, encoding="utf-8")
    print(f"wrote {out.name} ({len(html.encode('utf-8'))} bytes)")
