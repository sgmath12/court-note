(() => {
  'use strict';
  // 단식 매치 센터. 데이터 = singles-data.js (experiments/rally_near/export_site.py 로 생성).
  // 포인트 결과 일부(basis = inferred)는 게임 점수에 맞춘 추정이라 화면에서 점선/흐리게 구분하고, '확인된 포인트만' 으로 뺄 수 있게 한다.
  const D = window.SINGLES;
  if (!D) return;
  const app = document.getElementById('app');
  const PL = ['LOGO', 'PLAIN'], other = p => p === 'LOGO' ? 'PLAIN' : 'LOGO';
  const name = p => D.names[p];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const clock = n => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
  const chip = p => `<i class="chip ${p}"></i>`;
  const KIND = {serve: '서브', stroke: '스트로크', net: '발리', overhead: '스매시'};
  const HOW = {win: '위너', ace: '서브 에이스', err_net: '네트 범실', err_out: '아웃 범실', err: '범실'};
  const howText = p => p.how === 'win' || p.how === 'ace' ? `${name(p.winner)} ${HOW[p.how]}` : `${name(other(p.winner))} ${HOW[p.how]}`;
  const isErr = p => p.how.startsWith('err');
  const P = D.points, NP = P.length, inf = p => p.basis === 'inferred';
  const SET1 = D.shots.filter(s => s.unit < NP);
  const maxRally = Math.max(...P.map(p => p.rally));
  const GAMES = [...new Set(P.map(p => p.game))].map(g => {
    const pts = P.filter(p => p.game === g), last = pts[pts.length - 1];
    return {g, pts, server: pts[0].server, winner: last.winner, after: [...last.games]};
  });
  GAMES.forEach(G => { G.after[G.winner === 'LOGO' ? 0 : 1] += 1; });
  let onlySeen = false;
  const pts = () => onlySeen ? P.filter(p => !inf(p)) : P;

  // ---------- 매치 스탯 ----------
  const frac = (a, b) => ({v: a, d: b, pct: b ? Math.round(a / b * 100) : null});
  function stats() {
    const A = pts(), ids = new Set(A.map(p => p.i)), S = SET1.filter(s => ids.has(s.unit));
    const row = (k, sub, f, opt = {}) => ({k, sub, v: PL.map(f), ...opt});
    return [
      row('획득 포인트', '', p => A.filter(q => q.winner === p).length),
      row('서브 게임 킵', '1세트 전체', p => { const G = GAMES.filter(G => G.server === p); return frac(G.filter(G => G.winner === p).length, G.length); }, {fixed: true}),
      row('첫 서브 성공률', '', p => { const Q = A.filter(q => q.server === p); return frac(Q.filter(q => q.first_in).length, Q.length); }),
      row('첫 서브 득점률', '', p => { const Q = A.filter(q => q.server === p && q.first_in); return frac(Q.filter(q => q.winner === p).length, Q.length); }),
      row('세컨 서브 득점률', '', p => { const Q = A.filter(q => q.server === p && !q.first_in); return frac(Q.filter(q => q.winner === p).length, Q.length); }),
      row('리턴 득점률', '', p => { const Q = A.filter(q => q.server !== p); return frac(Q.filter(q => q.winner === p).length, Q.length); }),
      row('위너', '서브 에이스 포함', p => A.filter(q => q.winner === p && !isErr(q)).length),
      row('범실', '', p => A.filter(q => q.winner !== p && isErr(q)).length, {low: true,
        note: p => { const E = A.filter(q => q.winner !== p && isErr(q)); return `네트 ${E.filter(q => q.how === 'err_net').length} · 아웃 ${E.filter(q => q.how === 'err_out').length}`; }}),
      row('타구 수', '자동 판정', p => S.filter(s => s.player === p).length, {neutral: true}),
      row('발리 · 스매시', '', p => S.filter(s => s.player === p && (s.kind === 'net' || s.kind === 'overhead')).length, {neutral: true}),
    ];
  }
  const num = x => typeof x === 'number' ? x : x.pct === null ? null : x.pct;
  const show = (x, r, p) => {
    if (typeof x === 'number') return `${x}${r.note ? `<small>${r.note(p)}</small>` : ''}`;
    return x.pct === null ? '–' : `${x.pct}%<small>${x.v}/${x.d}</small>`;
  };
  function statsHtml() {
    return stats().map(r => {
      const [a, b] = r.v.map(num), tot = (a || 0) + (b || 0);
      const lead = r.neutral || a === null || b === null || a === b ? -1 : (a > b) !== !!r.low ? 0 : 1;
      const w = i => tot ? ((i ? b : a) || 0) / tot * 100 : 0;
      return `<div class="stat"><div class="l"><span class="v ${lead === 0 ? 'lead' : ''}">${show(r.v[0], r, 'LOGO')}</span>
        <span class="k">${r.k}${r.sub ? `<small>${r.sub}</small>` : ''}</span><span class="v ${lead === 1 ? 'lead' : ''}">${show(r.v[1], r, 'PLAIN')}</span></div>
        <div class="bars"><i><b style="width:${w(0)}%"></b></i><i><b style="width:${w(1)}%"></b></i></div></div>`;
    }).join('');
  }

  // ---------- 포인트 흐름: 위 = 로고 옷 획득, 아래 = 무지 옷 획득, 높이 = 랠리 구 수 ----------
  const BW = 13, GAP = 4, GG = 16, MID = 150, UNIT = 108 / maxRally;
  let x = 30; const PX = [];
  GAMES.forEach((G, gi) => { if (gi) x += GG; G.x0 = x; G.pts.forEach(p => { PX[p.i] = x; x += BW + GAP; }); G.x1 = x - GAP; });
  const FW = x + 10;
  const flowSvg = `<svg viewBox="0 0 ${FW} 300" role="img" aria-label="포인트 순서대로 누가 얻었는지와 랠리 길이">
    <text x="0" y="${MID - 8}">↑</text><text x="0" y="${MID + 18}">↓</text>
    ${GAMES.slice(1).map(G => `<line class="gsep" x1="${G.x0 - GG / 2}" y1="34" x2="${G.x0 - GG / 2}" y2="266"/>`).join('')}
    ${GAMES.map(G => `<text x="${(G.x0 + G.x1) / 2}" y="292" text-anchor="middle">G${G.g} · ${G.after[0]}-${G.after[1]}</text>`).join('')}
    ${P.map(p => { const h = Math.max(3, p.rally * UNIT), up = p.winner === 'LOGO', y = up ? MID - 1 - h : MID + 1, col = `var(--${p.winner})`;
      const tip = !isErr(p) ? `<circle cx="${PX[p.i] + BW / 2}" cy="${up ? y - 6 : y + h + 6}" r="3.2" fill="var(--ball)"/>` : '';
      return `<g class="pt ${inf(p) ? 'inf' : ''}" data-point="${p.i}" tabindex="0" role="button" aria-label="${esc(`게임 ${p.game} ${p.call} ${name(p.winner)} 획득`)}">
        <rect class="hit" x="${PX[p.i] - 2}" y="30" width="${BW + 4}" height="240"/>
        <rect class="bar" x="${PX[p.i]}" y="${y}" width="${BW}" height="${h}" fill="${col}" stroke="${col}"/>${tip}</g>`; }).join('')}
    <line class="axis" x1="24" y1="${MID}" x2="${FW - 6}" y2="${MID}"/>
  </svg>`;

  // ---------- 랠리 길이별 승부 ----------
  const BUCKETS = [[1, 3, '1–3구'], [4, 6, '4–6구'], [7, 9, '7–9구'], [10, 99, '10구 이상']];
  function bucketsHtml() {
    return BUCKETS.map(([a, b, lab]) => {
      const Q = pts().filter(p => p.rally >= a && p.rally <= b), n = PL.map(w => Q.filter(p => p.winner === w).length);
      return `<div class="bucket"><div class="l"><span>${lab}</span><span><b>${Q.length}</b>포인트</span></div>
        <div class="stack">${PL.map((w, i) => `<i class="${w}" style="flex-grow:${n[i]}" title="${esc(name(w))} ${n[i]}">${n[i] || ''}</i>`).join('')}</div></div>`;
    }).join('');
  }
  function insight() {
    const A = pts(), short = A.filter(p => p.rally <= 3), long = A.filter(p => p.rally >= 7);
    const w = (Q, p) => Q.filter(q => q.winner === p).length;
    return `짧은 랠리(3구 이하)에서 ${esc(name('LOGO'))} <b>${w(short, 'LOGO')}</b> : ${esc(name('PLAIN'))} <b>${w(short, 'PLAIN')}</b>,
      긴 랠리(7구 이상)에서 <b>${w(long, 'LOGO')}</b> : <b>${w(long, 'PLAIN')}</b>. 1세트 ${A.length}포인트뿐이라 경향 후보로만 보세요.`;
  }

  // ---------- 포인트를 얻은 방법 ----------
  function howHtml() {
    return PL.map(p => {
      const W = pts().filter(q => q.winner === p), own = W.filter(q => !isErr(q)).length, gift = W.length - own;
      return `<div><div class="who">${chip(p)}${esc(name(p))}<small>${W.length}포인트</small></div><div class="seg">
        ${own ? `<i class="w" style="flex-grow:${own}">위너 ${own}</i>` : ''}${gift ? `<i class="e" style="flex-grow:${gift}">상대 범실 ${gift}</i>` : ''}</div></div>`;
    }).join('');
  }

  // ---------- 코트: 친 사람 쪽 반코트로 접어서 (아래 = 베이스라인, 위 = 네트) ----------
  const LEN = 23.77, NET = 11.885, HW = 5.485, SG = 4.115, SV = 5.485, K = 22, MX = 7, Y0 = -4.2, Y1 = 12.6;
  const fold = s => s.y > NET ? [-s.x, LEN - s.y] : [s.x, s.y];
  const cxp = v => ((Math.max(-MX + .3, Math.min(MX - .3, v)) + MX) * K).toFixed(1), cyp = v => ((Y1 - Math.max(Y0 + .3, Math.min(Y1 - .3, v))) * K).toFixed(1);
  const L = (a, b, c, d, cl = 'ln') => `<line class="${cl}" x1="${cxp(a)}" y1="${cyp(b)}" x2="${cxp(c)}" y2="${cyp(d)}"/>`;
  let courtMode = 'end';
  function courtSvg(p) {
    const ends = P.filter(q => q.end && q.end.player === p && q.end.x !== null);
    const all = courtMode === 'all' ? D.shots.filter(s => s.player === p && s.x !== null) : [];
    return `<svg viewBox="0 0 ${2 * MX * K} ${(Y1 - Y0) * K}" role="img" aria-label="${esc(name(p))} 타구 위치">
      <rect class="run" x="0" y="0" width="${2 * MX * K}" height="${(Y1 - Y0) * K}"/>
      <rect class="surf" x="${cxp(-HW)}" y="${cyp(NET)}" width="${2 * HW * K}" height="${NET * K}"/>
      ${L(-HW, 0, HW, 0)}${L(-HW, 0, -HW, NET)}${L(HW, 0, HW, NET)}${L(-SG, 0, -SG, NET)}${L(SG, 0, SG, NET)}${L(-SG, SV, SG, SV)}${L(0, SV, 0, NET)}${L(0, 0, 0, .3)}
      ${L(-HW - .8, NET, HW + .8, NET, 'net')}
      <text x="${cxp(0)}" y="${cyp(Y0) - 8}" text-anchor="middle">베이스라인 쪽</text>
      ${all.map(s => { const [a, b] = fold(s); return `<circle class="all" data-shot="${s.t}" cx="${cxp(a)}" cy="${cyp(b)}" r="3.4" fill="var(--${p})"/>`; }).join('')}
      ${ends.map(q => { const [a, b] = fold(q.end); return `<circle class="${isErr(q) ? 'e' : 'w'} ${inf(q) ? 'inf' : ''}" data-point="${q.i}" cx="${cxp(a)}" cy="${cyp(b)}" r="7"/>`; }).join('')}
    </svg>`;
  }
  const courtsHtml = () => PL.map(p => {
    const E = P.filter(q => q.end && q.end.player === p);
    return `<div><h3>${chip(p)}${esc(name(p))}<small>끝낸 샷 ${E.length} · 위너 ${E.filter(q => !isErr(q)).length} · 범실 ${E.filter(isErr).length}</small></h3>${courtSvg(p)}</div>`;
  }).join('');

  // ---------- 게임별 포인트 ----------
  const gamesHtml = GAMES.map(G => `<div class="game"><div class="gl"><b>G${G.g}</b>${G.pts.length}포인트<small>${chip(G.server)}${esc(name(G.server))} 서브</small></div>
    <div class="pts">${G.pts.map(p => `<button class="pchip ${inf(p) ? 'inf' : ''}" data-point="${p.i}">${chip(p.winner)}${p.call}<em>${p.rally}구</em></button>`).join('')}</div>
    <div class="res">${esc(name(G.winner))} 획득<b>${G.after[0]}-${G.after[1]}</b></div></div>`).join('');

  // ---------- 선수 리뷰 (singles-review.js, 사람이 쓴 글) ----------
  const RV = window.SINGLES_REVIEW;
  const tchips = ts => ts.map(t => `<button class="tchip" data-t="${t}">${clock(t)}</button>`).join('');
  const items = L => `<ul>${L.map(it => `<li><b>${esc(it.title)}</b><p>${esc(it.text)}</p>${it.t.length ? `<div class="ts">${tchips(it.t)}</div>` : ''}</li>`).join('')}</ul>`;
  const reviewHtml = () => !RV ? '' : `<section><div class="sh"><h2>선수 리뷰</h2><p>${esc(RV.date)} · 자세 장면 + 경기 기록으로 본 의견</p></div>
    <div class="two">${['PLAIN', 'LOGO'].map(p => { const r = RV.players[p]; return `<article class="panel review">
      <header><div><span class="who">${chip(p)}${esc(name(p))}</span><p>${esc(r.headline)}</p></div><div class="ntrp"><small>NTRP 추정</small><b>${r.ntrp}</b><small>${esc(r.sub)}</small></div></header>
      <figure><div class="toggle" data-fig="${p}"><button data-form="form-${p}-serve.jpg" aria-pressed="true">서브</button><button data-form="form-${p}-fh.jpg" aria-pressed="false">포핸드</button></div>
        <img id="fig-${p}" src="form-${p}-serve.jpg" alt="${esc(name(p))} 연속 장면" loading="lazy"><figcaption>왼쪽에서 오른쪽으로 시간 순서 · 줄마다 다른 장면</figcaption></figure>
      <div class="lists"><div class="good"><h3>잘하는 점</h3>${items(r.good)}</div><div class="work"><h3>연습할 점</h3>${items(r.work)}</div></div></article>`; }).join('')}</div>
    <div class="panel summary"><h3>정리</h3><p>${esc(RV.summary)}</p></div>
    <div class="panel limits"><h3>이 판단의 한계</h3><p class="basis">${esc(RV.basis)}</p><ul>${RV.limits.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div></section>`;

  const won = PL.map(p => P.filter(q => q.winner === p).length), longest = P.reduce((a, b) => b.rally > a.rally ? b : a);
  const nInf = P.filter(inf).length, final = D.games, lead = final[0] > final[1] ? 0 : 1;

  app.innerHTML = `
  <div class="hero">
    <div>
      <p class="eyebrow">2026.10.30 · 단식 · 1세트</p>
      <h1>${esc(name(PL[lead]))} ${Math.max(...final)}–${Math.min(...final)} 승</h1>
      <div class="bug"><div class="tab">FINAL<small>1세트 · 노애드</small></div>
        ${PL.map((p, i) => `<div class="row ${i === lead ? '' : 'lose'}"><span>${chip(p)}</span><b>${esc(name(p))}</b><span class="g">${final[i]}</span></div>`).join('')}</div>
      <div class="facts"><div><b>${NP}</b><span>포인트</span></div><div><b>${won[0]}–${won[1]}</b><span>포인트 획득</span></div>
        <div><b data-point="${longest.i}" style="cursor:pointer">${longest.rally}구</b><span>최장 랠리 (G${longest.game})</span></div></div>
      <p class="note">포인트 결과 ${NP}개 중 ${nInf}개는 게임 점수(6:1)에 맞춘 추정입니다. 화면에서 점선·흐린 색으로 표시합니다.</p>
    </div>
    <div class="player">
      <video id="video" controls preload="metadata" playsinline src="singles-highlight.mp4"></video>
      <div class="vbar"><button data-src="singles-highlight.mp4" aria-pressed="true">하이라이트 · 3구 이상</button><button data-src="singles-match.mp4" aria-pressed="false">전체 경기</button>
        <span class="now" id="now">포인트를 누르면 그 장면으로 이동합니다</span></div>
    </div>
  </div>

  <section><div class="sh"><h2>매치 스탯</h2><div class="toggle" id="scope"><button data-seen="0" aria-pressed="true">전체 ${NP}포인트</button><button data-seen="1" aria-pressed="false">확인된 ${NP - nInf}포인트만</button></div></div>
    <div class="panel"><div class="stats-head"><span>${chip('LOGO')}${esc(name('LOGO'))}</span><span></span><span>${esc(name('PLAIN'))}${chip('PLAIN')}</span></div>
      <div id="stats">${statsHtml()}</div><p class="foot">노란 숫자 = 더 나은 쪽 (범실은 적은 쪽, 타구 수·발리·스매시는 비교 안 함). 타구 수와 샷 종류는 자동 판정이라 몇 개씩 틀릴 수 있습니다.</p></div></section>

  ${reviewHtml()}

  <section><div class="sh"><h2>포인트 흐름</h2><p>막대 하나 = 포인트 하나 · 높이 = 랠리 구 수 · 누르면 영상 재생</p></div>
    <div class="panel"><div class="flow" id="flow">${flowSvg}</div>
      <div class="legend"><span><i class="sw" style="background:var(--LOGO)"></i>${esc(name('LOGO'))} 획득</span><span><i class="sw" style="background:var(--PLAIN)"></i>${esc(name('PLAIN'))} 획득</span>
        <span><i class="chip" style="background:var(--ball)"></i>위너로 끝남</span><span><i class="sw inf"></i>결과 추정</span></div></div></section>

  <section class="two">
    <div><div class="sh"><h2>랠리 길이별 승부</h2></div><div class="panel"><div class="buckets" id="buckets">${bucketsHtml()}</div><p class="insight" id="insight">${insight()}</p></div></div>
    <div><div class="sh"><h2>포인트를 얻은 방법</h2></div><div class="panel"><div class="how" id="how">${howHtml()}</div>
      <p class="insight">초록 = 내 공으로 끝낸 포인트 (위너·서브 에이스), 회색 = 상대가 범실해서 얻은 포인트.</p></div></div>
  </section>

  <section><div class="sh"><h2>어디서 끝냈나</h2><div class="toggle" id="cmode"><button data-mode="end" aria-pressed="true">포인트를 끝낸 샷</button><button data-mode="all" aria-pressed="false">모든 타구</button></div></div>
    <div class="panel"><div class="courts" id="courts">${courtsHtml()}</div>
      <div class="legend"><span><i class="chip" style="background:var(--win)"></i>위너</span><span><i class="chip" style="background:var(--err)"></i>범실</span>
        <span>친 사람 쪽 반코트로 접어서 그림 · 친 자리 기준 (공이 떨어진 곳 아님) · 먼 쪽 위치는 대략적</span></div></div></section>

  <section><div class="sh"><h2>게임별 포인트</h2><p>점 색 = 포인트를 얻은 선수 · 숫자 = 서브 쪽 기준 그 전 점수</p></div>
    <div class="panel games">${gamesHtml}</div>
    ${D.set2.length ? `<div class="panel set2" style="margin-top:12px"><span>2세트 (점수 기록 없음) · 랠리 ${D.set2.length}개</span>
      ${D.set2.map(r => `<button class="pchip" data-t0="${r.t0}" data-t1="${r.t1}">${clock(r.t0)}<em>${r.rally}구</em></button>`).join('')}</div>` : ''}
  </section>

  <div class="caveat"><p>타구·샷 종류·위치는 영상에서 자동으로 판정했습니다. 포인트 결과 ${NP}개 중 ${NP - nInf}개는 영상으로 확인했고(사용자 확인 포함), ${nInf}개는 게임 점수에 맞춘 추정입니다.</p>
    <p>한 세트 기록이라 표본이 작습니다. 숫자는 경향 후보로 보세요.</p></div>`;

  // ---------- 영상 ----------
  const video = document.getElementById('video'), now = document.getElementById('now');
  let stopAt = null, playing = null;
  function setSrc(src) {
    document.querySelectorAll('.vbar [data-src]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.src === src)));
    if (!video.src.endsWith(src)) video.src = src;
  }
  function clip(t0, t1, label, pi = null) {
    setSrc('singles-match.mp4'); stopAt = t1; playing = pi;
    const go = () => { video.currentTime = Math.max(0, t0); video.play().catch(() => {}); };
    if (video.readyState >= 1) go(); else video.addEventListener('loadedmetadata', go, {once: true});
    now.innerHTML = label; mark();
    video.scrollIntoView({behavior: 'smooth', block: 'center'});
  }
  const playPoint = p => clip(p.t0 - 1.5, p.t_end + 1.5, `<b>G${p.game} · ${p.call}</b> · ${p.rally}구 · ${esc(howText(p))}${inf(p) ? ' (추정)' : ''}`, p.i);
  function mark() { document.querySelectorAll('[data-point]').forEach(el => el.classList.toggle('on', Number(el.dataset.point) === playing)); }
  video.addEventListener('timeupdate', () => {
    if (stopAt !== null && video.currentTime >= stopAt) { video.pause(); stopAt = null; }
    if (!video.src.endsWith('singles-match.mp4')) return;
    const t = video.currentTime, p = P.find(q => t >= q.t0 - 2 && t <= q.t_end + 2);
    const i = p ? p.i : null;
    if (i !== playing) { playing = i; mark(); if (p) now.innerHTML = `<b>G${p.game} · ${p.call}</b> · ${p.rally}구 · ${esc(howText(p))}${inf(p) ? ' (추정)' : ''}`; }
  });
  video.addEventListener('error', () => { now.textContent = '영상을 불러오지 못했습니다. 영상 파일은 저장소에 올리지 않아 로컬에서만 재생됩니다.'; });

  // ---------- 클릭 / 키보드 / 툴팁 ----------
  app.addEventListener('click', e => {
    const pt = e.target.closest('[data-point]'), src = e.target.closest('[data-src]'), sc = e.target.closest('#scope button'),
      cm = e.target.closest('#cmode button'), r2 = e.target.closest('[data-t0]'), sh = e.target.closest('[data-shot]'),
      tc = e.target.closest('[data-t]'), fg = e.target.closest('[data-form]');
    if (tc) { const t = Number(tc.dataset.t); clip(t - 2.5, t + 2.5, `<b>${clock(t)}</b> 장면`); }
    if (fg) { const box = fg.closest('[data-fig]'); document.getElementById(`fig-${box.dataset.fig}`).src = fg.dataset.form;
      box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === fg))); }
    if (pt) playPoint(P[Number(pt.dataset.point)]);
    else if (r2) clip(Number(r2.dataset.t0) - 1.5, Number(r2.dataset.t1) + 1.5, `<b>2세트</b> · ${clock(Number(r2.dataset.t0))} 랠리`);
    else if (sh) { const t = Number(sh.dataset.shot); clip(t - 3, t + 4, `<b>${clock(t)}</b> 타구`); }
    if (src) { stopAt = null; playing = null; setSrc(src.dataset.src); now.textContent = src.dataset.src.includes('high') ? '3구 이상 이어진 포인트만 모았습니다' : '포인트를 누르면 그 장면으로 이동합니다'; mark(); }
    if (sc) {
      onlySeen = sc.dataset.seen === '1';
      document.querySelectorAll('#scope button').forEach(b => b.setAttribute('aria-pressed', String(b === sc)));
      document.getElementById('stats').innerHTML = statsHtml(); document.getElementById('buckets').innerHTML = bucketsHtml();
      document.getElementById('insight').innerHTML = insight(); document.getElementById('how').innerHTML = howHtml();
    }
    if (cm) {
      courtMode = cm.dataset.mode;
      document.querySelectorAll('#cmode button').forEach(b => b.setAttribute('aria-pressed', String(b === cm)));
      document.getElementById('courts').innerHTML = courtsHtml(); mark();
    }
  });
  app.addEventListener('keydown', e => {
    const g = e.target.closest('g[data-point]');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); playPoint(P[Number(g.dataset.point)]); }
  });
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.appendChild(tip);
  function showTip(el, x, y) {
    let head, body;
    if (el.dataset.point !== undefined) {
      const p = P[Number(el.dataset.point)];
      head = `G${p.game} · ${p.call} → ${name(p.winner)} 획득`;
      body = `${p.rally}구 · ${howText(p)}${p.end ? ` (${KIND[p.end.kind] || p.end.kind})` : ''} · ${p.first_in ? '첫 서브' : '세컨 서브'}${inf(p) ? ' · 결과 추정' : ''}`;
    } else if (el.dataset.shot !== undefined) {
      const s = D.shots.find(q => String(q.t) === el.dataset.shot); head = `${name(s.player)} · ${KIND[s.kind] || s.kind}`; body = `${clock(s.t)} · 누르면 재생`;
    } else return;
    tip.innerHTML = `<b>${esc(head)}</b>${esc(body)}`; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(x + 14, innerWidth - r.width - 8)) + 'px'; tip.style.top = Math.max(8, y - r.height - 12) + 'px';
  }
  const tipEl = e => e.target.closest && e.target.closest('g[data-point], circle[data-point], circle[data-shot], .pchip[data-point]');
  app.addEventListener('pointermove', e => { const el = tipEl(e); if (el) showTip(el, e.clientX, e.clientY); else tip.hidden = true; });
  app.addEventListener('pointerleave', () => { tip.hidden = true; });
  app.addEventListener('focusin', e => { const el = tipEl(e); if (el) { const r = el.getBoundingClientRect(); showTip(el, r.left + r.width / 2, r.top); } });
  app.addEventListener('focusout', () => { tip.hidden = true; });
})();
