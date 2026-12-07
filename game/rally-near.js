(() => {
  'use strict';
  const data = window.RALLY_NEAR;
  if (!data) return;
  const target = document.getElementById('near');
  const PL = ['W', 'B'];
  const kinds = {serve: '서브', stroke: '스트로크', net: '네트 플레이', overhead: '오버헤드'};
  const KO = ['serve', 'stroke', 'net', 'overhead'];
  const SERVICE = 5.485, NET = 11.885, HALF = 5.485, SINGLES = 4.115;
  const escape = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const time = n => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
  const name = p => data.players[p] || '선수 미확인';
  const match = data.shots.filter(s => s.status === 'match');
  const warmup = data.shots.filter(s => s.status === 'warmup');
  const excluded = data.shots.filter(s => s.status === 'excluded');
  const auto = match.filter(s => s.origin === 'pred'), added = match.filter(s => s.origin !== 'pred');
  const predicted = data.shots.filter(s => s.origin === 'pred');
  const count = (p, k) => match.filter(s => s.player === p && (!k || s.kind === k)).length;
  const front = p => match.filter(s => s.player === p && s.y !== null && s.y >= SERVICE).length;
  const where = s => s.y === null ? '위치 미확인' : s.y < 0 ? `베이스라인 뒤 ${(-s.y).toFixed(1)} m` : s.y >= SERVICE ? `서비스라인 앞 (베이스라인에서 ${Math.min(s.y, NET).toFixed(1)} m)` : `베이스라인에서 ${s.y.toFixed(1)} m`;
  const serves = match.filter(s => s.kind === 'serve');
  // 결과: 범실 = 네트(화면으로 확인) / 아웃(상대 반응 + 점수 흐름으로 추정), 서브 폴트 = 같은 자리에서 곧바로 다시 서브
  const OUT = {net: ['범실 · 네트', 'error'], out: ['범실 · 아웃 (추정)', 'error'], fault: ['서브 폴트', 'fault'], win: ['득점타', 'in']};
  const REST = {cont: '랠리 계속', opp: '상대 범실', unknown: '결과 미확인'};
  const points = data.points || [], games = [...new Set(points.map(p => p.game))];
  const HOW = {win: '득점타', opp_net: '상대 범실 · 네트', opp_out: '상대 범실 · 아웃', opp_miss: '상대 범실', opp_df: '상대 더블 폴트', err_net: '범실 · 네트', err_out: '범실 · 아웃', opp_win: '상대 득점타'};
  const ptClass = p => (p.won ? 'won' : p.how.startsWith('err') ? 'err' : 'lost') + (p.basis === 'inferred' ? ' inf' : '');
  const server = p => p.server === 'far' ? '상대' : name(p.server);
  const CALL = ['0', '15', '30', '40'];
  points.forEach(p => { const before = points.filter(q => q.game === p.game && q.point <= p.point), us = before.filter(q => q.won).length, them = before.length - us;
    p.label = `${p.game}-${p.point}`; p.score = us === 4 ? '게임' : them === 4 ? '게임 (상대)' : `${CALL[us]}-${CALL[them]}`; });
  const gameScore = g => { const P = points.filter(p => p.game === g), us = P.filter(p => p.won).length; return [us, P.length - us]; };
  const gamesWon = games.filter(g => { const [a, b] = gameScore(g); return a > b; }).length;
  const nets = p => match.filter(s => s.outcome === 'net' && (!p || s.player === p)).length, outs = p => match.filter(s => s.outcome === 'out' && (!p || s.player === p)).length;
  const group = s => s.outcome === 'net' || s.outcome === 'out' ? 'error' : s.outcome === 'fault' ? 'fault' : s.outcome === 'win' ? 'win' : s.outcome;
  const tally = (g, p) => match.filter(s => group(s) === g && (!p || s.player === p)).length;
  const maxBar = Math.max(...PL.flatMap(p => KO.map(k => count(p, k))), 1);
  const dot = p => `<i class="near-dot ${p}"></i>`;
  const legend = `<div class="near-legend">${PL.map(p => `<span>${dot(p)}${escape(name(p))}</span>`).join('')}</div>`;

  // ---------- 코트 지도 (가까운 쪽 반코트 탑뷰, 1 m = 26 px) ----------
  const S = 26, MX = 7.2, Y0 = -3.6, Y1 = 12.6, G = 72;       // G = 왼쪽 축 라벨 자리 (px)
  const px = x => G + (x + MX) * S, py = y => (Y1 - y) * S;
  const cx = x => px(Math.max(-MX + 0.3, Math.min(MX - 0.3, x))).toFixed(1), cy = y => py(Math.max(Y0 + 0.3, Math.min(11.4, y))).toFixed(1);
  const L = (x1, y1, x2, y2, c = 'cl') => `<line class="${c}" x1="${px(x1)}" y1="${py(y1)}" x2="${px(x2)}" y2="${py(y2)}"/>`;
  const axis = (y, t) => `<text x="${G - 10}" y="${py(y) + 4}" text-anchor="end">${t}</text>`;
  const shotG = (s, inner) => `<g class="shot" data-shot="${s.id}" tabindex="0" role="button" aria-label="${escape(`${time(s.t)} ${name(s.player)} ${kinds[s.kind]}`)}">${inner}</g>`;
  const mapSvg = `<svg class="near-svg near-map" viewBox="0 0 ${G + 2 * MX * S} ${(Y1 - Y0) * S}" role="img" aria-label="가까운 쪽 반코트 위의 타구 위치">
    <rect class="runoff" x="${G}" y="0" width="${2 * MX * S}" height="${(Y1 - Y0) * S}" rx="8"/>
    <rect class="court" x="${px(-HALF)}" y="${py(NET)}" width="${2 * HALF * S}" height="${NET * S}"/>
    ${L(-SINGLES, SERVICE, SINGLES, SERVICE)}${L(-SINGLES, SERVICE, -SINGLES, NET)}${L(SINGLES, SERVICE, SINGLES, NET)}${L(0, SERVICE, 0, NET)}${L(0, 0, 0, 0.35)}
    ${L(-HALF - 0.9, NET, HALF + 0.9, NET, 'net')}
    ${axis(NET, '네트')}${axis(SERVICE, '서비스라인')}${axis(0, '베이스라인')}
    <text x="${px(0)}" y="${(Y1 - Y0) * S - 10}" text-anchor="middle">카메라 쪽</text>
    ${match.filter(s => s.x !== null).map(s => shotG(s, `<circle class="mark ${s.player}" cx="${cx(s.x)}" cy="${cy(s.y)}" r="5.5"/><circle class="hit" cx="${cx(s.x)}" cy="${cy(s.y)}" r="12"/>`)).join('')}
  </svg>`;

  // ---------- 타임라인 (선수별 줄, 서비스 게임 띠, 타구 눈금) ----------
  let TW = 600; const TL = 84, TR = 14, laneY = {W: 34, B: 70}, tx = t => (TL + t / data.duration * (TW - TL - TR)).toFixed(1);
  const lineSvg = () => { const step = TW < 460 ? 240 : 120, ticks = []; for (let t = 0; t < data.duration; t += step) ticks.push(t);
   return `<svg class="near-svg" viewBox="0 0 ${TW} 118" role="img" aria-label="영상 시간에 따른 타구">
    ${ticks.map(t => `<line class="grid" x1="${tx(t)}" y1="14" x2="${tx(t)}" y2="92"/><text x="${tx(t)}" y="110" text-anchor="middle">${time(t)}</text>`).join('')}
    <line class="base" x1="${TL}" y1="92" x2="${TW - TR}" y2="92"/>
    ${data.serve_games.map(g => `<rect class="band ${g.player}" x="${tx(g.t0 - 4)}" y="${laneY[g.player] - 15}" width="${(tx(g.t1 + 8) - tx(g.t0 - 4)).toFixed(1)}" height="30" rx="4"><title>${escape(name(g.player))} 서비스 게임 ${time(g.t0)}–${time(g.t1)}</title></rect>`).join('')}
    ${PL.map(p => `<circle class="${p}" cx="8" cy="${laneY[p]}" r="4.5"/><text class="lane" x="19" y="${laneY[p] + 4}">${escape(name(p))}</text>`).join('')}
    ${match.map(s => shotG(s, `<rect class="mark ${s.player}" x="${tx(s.t) - 2.5}" y="${laneY[s.player] - 11}" width="5" height="22" rx="2.5"/>${OUT[s.outcome] ? `<circle class="o-${OUT[s.outcome][1]}" cx="${tx(s.t)}" cy="${laneY[s.player] - 16}" r="3.5"/>` : ''}<rect class="hit" x="${tx(s.t) - 7}" y="${laneY[s.player] - 21}" width="14" height="37"/>`)).join('')}
    <line class="head" id="near-head" x1="${TL}" y1="12" x2="${TL}" y2="94" hidden/>
  </svg>`; };

  const game = (g, i) => {
    const second = g.second.length, pts = g.serves.length - second;
    return `<tr><td>${i + 1}</td><td><span class="rally-player">${dot(g.player)}${escape(name(g.player))}</span></td><td>${time(g.t0)}–${time(g.t1)}</td><td class="num">${g.serves.length}</td><td class="num">${second}</td><td class="num">${pts}</td></tr>`;
  };

  target.innerHTML = `
    <div class="rally-hero"><div><div class="rally-label">실제 경기 · 자동 판정 + 프레임 검수</div><h1>눈높이 복식 타구 리포트</h1><p class="rally-sub">가까운 쪽 두 선수의 범실 <b>${tally('error')}개</b> (네트 ${nets()} · 아웃 ${outs()}), 서브 폴트 <b>${tally('fault')}개</b>.${points.length ? ` ${points.length}포인트 중 ${points.filter(p => p.won).length}포인트를 가져갔습니다 (게임 ${gamesWon}:${games.length - gamesWon}).` : ''}<br>점이나 목록을 누르면 영상에서 바로 확인할 수 있습니다.</p></div><aside class="rally-score near-score"><span>복식 · 2026.04.15 야간 / 영상 ${time(data.duration)} · 친 횟수</span>${PL.map(p => `<div><b>${dot(p)}${escape(name(p))}</b><strong>${count(p)}</strong></div>`).join('')}</aside></div>
    <div class="rally-kpis"><div class="rally-kpi confirmed"><span>친 횟수</span><b>${match.length}</b><small>경기 중 라켓으로 공을 친 횟수 · 포인트 수가 아님</small></div><div class="rally-kpi error"><span>범실</span><b>${tally('error')}</b><small>네트 ${nets()} (화면으로 확인) · 아웃 ${outs()} (추정)</small></div><div class="rally-kpi"><span>서브 폴트</span><b>${tally('fault')}</b><small>서브 ${serves.length}개 중 · 전부 첫 서브, 더블 폴트 없음</small></div><div class="rally-kpi"><span>득점타</span><b>${tally('win')}</b><small>상대가 받지 못한 공</small></div></div>
    <div class="rally-coverage"><span>자동 판정이 잡은 타구</span><div class="near-meter" aria-hidden="true"><i style="width:${auto.length / match.length * 100}%"></i><u></u></div><span>${match.length}개 중 ${auto.length}개 · 나머지 ${added.length}개는 검수에서 추가</span></div>

    <div class="rally-section"><h2>선수별 기록</h2><p>친 횟수는 포인트 중에 라켓으로 공을 친 횟수입니다 (폴트 서브를 받아넘긴 공은 뺐습니다). 네트 범실은 공이 네트에 걸리는 게 화면에 보인 것입니다. 먼 쪽 라인은 보이지 않아 <b>아웃 범실은 추정</b>입니다 — 상대가 공을 치지 않고 잡거나 흘려보냈고, 게임 점수 흐름과도 맞는 경우만 넣었습니다.</p>
      <div class="near-two">
        <div class="rally-card"><div class="rally-card-head"><h2>샷 구성</h2>${legend}</div><div class="near-pad"><div class="near-bars">${KO.map(k => `<div class="row"><span class="lab">${kinds[k]}</span><div class="pair near-axis">${PL.map(p => `<div class="bar" tabindex="0" data-tip="${escape(`${count(p, k)}개|${name(p)} · ${kinds[k]}|${p}`)}"><i class="near-fill ${p}" style="width:${count(p, k) / maxBar * 82}%"></i><span class="val">${count(p, k)}</span></div>`).join('')}</div></div>`).join('')}</div><p class="near-sub">샷 종류는 자세와 위치 규칙으로 정했습니다. 포핸드·백핸드는 등 뒤 각도라 가르지 않습니다.</p></div></div>
        <div class="rally-card rally-table-wrap"><table class="rally-table near-tight"><thead><tr><th>선수</th><th class="num">친 횟수</th><th class="num">범실</th><th class="num">서브 폴트</th><th class="num">득점타</th><th class="num">상대 범실</th></tr></thead><tbody>${PL.map(p => `<tr><td><span class="rally-player">${dot(p)}${escape(name(p))}</span></td><td class="num">${count(p)}</td><td class="num">${tally('error', p)}</td><td class="num">${tally('fault', p)}</td><td class="num">${tally('win', p)}</td><td class="num">${tally('opp', p)}</td></tr>`).join('')}</tbody></table><p class="near-sub" style="padding:0 20px 18px">범실 내역: ${PL.map(p => `${escape(name(p))} 네트 ${nets(p)} · 아웃 ${outs(p)}`).join(' / ')}. 상대 범실 = 이 선수의 타구(서브 포함) 다음에 상대가 친 공이 네트에 걸리거나 나간 경우. 나머지 ${tally('cont')}번은 랠리가 이어진 타구입니다${tally('unknown') ? ` (결과 미확인 ${tally('unknown')}번 포함 안 됨)` : ''}.</p></div>
      </div>
    </div>

    ${points.length ? `<div class="rally-section"><h2>포인트 기록</h2><p>${points.length}포인트를 서브부터 끝까지 다시 본 기록입니다. 우리 ${points.filter(p => p.won).length} · 상대 ${points.filter(p => !p.won).length}. 잃은 ${points.filter(p => !p.won).length}포인트 중 ${points.filter(p => p.how.startsWith('err')).length}개가 범실, ${points.filter(p => p.how === 'opp_win').length}개는 상대 득점타입니다. 점이나 줄을 누르면 그 포인트를 영상으로 봅니다.</p>
      <div class="rally-card"><div class="near-pad near-games">${games.map(g => { const P = points.filter(p => p.game === g), [a, b] = gameScore(g);
        return `<div class="near-game"><span class="lab">게임 ${g} <small>${escape(server(P[0]))} 서브</small></span><div class="pts">${P.map(p => `<button class="near-pt ${ptClass(p)}" data-point="${points.indexOf(p)}" data-tip="${escape(`${p.won ? '우리 득점' : '상대 득점'} · ${HOW[p.how]}${p.basis === 'inferred' ? ' (추정)' : ''}|${time(p.t0)} · ${p.score} · ${p.note}|`)}" aria-label="${escape(`포인트 ${p.label} ${time(p.t0)} ${p.won ? '우리 득점' : '상대 득점'} ${HOW[p.how]}`)}"><i></i></button>`).join('')}</div><b>${a}:${b}</b></div>`; }).join('')}
        <p class="near-sub"><span class="near-key"><i class="pt won"></i>우리 득점</span> <span class="near-key"><i class="pt err"></i>우리 범실로 잃음</span> <span class="near-key"><i class="pt lost"></i>상대 득점타로 잃음</span> <span class="near-key"><i class="pt won inf"></i>속이 빈 점 = 추정</span><br>노애드 방식으로 보입니다 (게임 3 은 40-40 에서 한 포인트로 끝남). 추정 = 공이 떨어진 곳이 화면에 안 보여 상대 반응과 게임 점수 흐름으로 정한 것.</p></div></div>
      <details class="rally-details" open><summary>포인트 ${points.length}개 표로 보기</summary><div class="rally-table-wrap"><table class="rally-table near-points"><thead><tr><th>포인트</th><th>시각</th><th>서버</th><th>결과</th><th>어떻게</th><th>점수 <small>(우리-상대)</small></th><th>화면에서 본 것</th></tr></thead><tbody>${points.map((p, i) => `<tr data-point="${i}" tabindex="0"><td>${p.label}</td><td>${time(p.t0)}</td><td>${escape(server(p))}${p.first_fault !== null ? `<small> · 첫 서브 폴트</small>` : ''}</td><td><span class="near-key"><i class="pt ${ptClass(p)}"></i>${p.won ? '우리' : '상대'}</span></td><td>${HOW[p.how]}${p.basis === 'inferred' ? ' <small>(추정)</small>' : ''}</td><td>${p.score}</td><td>${escape(p.note)}</td></tr>`).join('')}</tbody></table></div></details>
    </div>` : ''}

    <div class="rally-section"><h2>가까운 쪽 서비스 게임</h2><p>같은 선수의 서브가 이어지는 구간입니다. 같은 자리에서 곧바로 다시 서브하면 앞의 서브를 폴트로 봤습니다 (레트일 수도 있습니다).</p>
      <div class="rally-card rally-table-wrap"><table class="rally-table"><thead><tr><th>순서</th><th>서버</th><th>영상 구간</th><th class="num">서브</th><th class="num">첫 서브 폴트</th><th class="num">서브한 포인트</th></tr></thead><tbody>${data.serve_games.map(game).join('')}</tbody></table></div>
    </div>

    <div class="near-filters"><h2>장면으로 확인하기</h2><div class="near-group" id="near-fp"><span>선수</span><button class="rally-filter" data-player="" aria-pressed="true">전체</button>${PL.map(p => `<button class="rally-filter" data-player="${p}" aria-pressed="false">${escape(name(p))}</button>`).join('')}</div><div class="near-group" id="near-fk"><span>종류</span><button class="rally-filter" data-kind="" aria-pressed="true">전체</button>${KO.map(k => `<button class="rally-filter" data-kind="${k}" aria-pressed="false">${kinds[k]}</button>`).join('')}</div><div class="near-group" id="near-fo"><span>결과</span><button class="rally-filter" data-out="" aria-pressed="true">전체</button><button class="rally-filter" data-out="error" aria-pressed="false">범실 ${tally('error')}</button><button class="rally-filter" data-out="fault" aria-pressed="false">서브 폴트 ${tally('fault')}</button><button class="rally-filter" data-out="win" aria-pressed="false">득점타 ${tally('win')}</button></div></div>
    <div class="rally-grid" style="margin-top:0"><div class="rally-card"><div class="rally-card-head"><h2>영상</h2><span>타구 3초 전부터 5초 뒤까지</span></div><video id="near-video" class="rally-video" src="rally-near-match.mp4" controls playsinline preload="metadata" poster="rally-near-poster.jpg"></video><div class="rally-caption"><span id="near-now" aria-live="polite">점이나 목록에서 장면을 선택하세요.</span><button id="near-replay" hidden>다시 보기 ↺</button></div><div class="near-pad" style="padding-top:14px"><div id="near-line"></div><p class="near-sub">눈금 하나가 한 번 친 것, 옅은 띠는 그 선수의 서비스 게임입니다. 눈금 위 점: <span class="near-key"><i class="o-error"></i>범실</span> <span class="near-key"><i class="o-fault"></i>서브 폴트</span> <span class="near-key"><i class="o-in"></i>득점타</span></p></div></div>
      <div class="rally-card"><div class="rally-card-head"><h2>타구 목록</h2><span id="near-count"></span></div><div class="rally-detail-list near-event-list" id="near-events"></div></div></div>
    <div class="near-two" style="margin-top:20px"><div class="rally-card"><div class="rally-card-head"><h2>타구 위치</h2>${legend}</div><div class="near-pad">${mapSvg}<p class="near-sub">발목 위치를 코트 좌표로 옮긴 추정값입니다. 네트 쪽은 1 m 안팎의 오차가 있습니다.</p></div></div>
      <div><div class="rally-notes" style="grid-template-columns:1fr;margin:0"><article class="rally-note"><span>01 / 집계 범위</span><h3>가까운 쪽에서 친 ${match.length}번</h3><p>카메라 쪽 두 선수의 타구만 셉니다. 먼 쪽 선수는 타구 수를 세지 않고, 포인트가 어떻게 끝났는지만 포인트 기록에 적었습니다.</p></article><article class="rally-note"><span>02 / 자동 판정</span><h3>자동 ${auto.length}개 + 검수 추가 ${added.length}개</h3><p>타구음과 자세로 찾은 후보 ${predicted.length}개 중 ${auto.length}개가 경기 타구였습니다. 소리가 작거나 스윙이 작은 타구는 검수에서 넣었습니다.</p></article><article class="rally-note"><span>03 / 검수 방법</span><h3>공 궤적 + 점수 흐름</h3><p>포인트마다 공이 지나간 자국을 한 장에 겹쳐 서브부터 끝까지 봤습니다. 네트 범실은 궤적이 네트에서 끝나고 네트가 출렁이는 것으로 확인했습니다. 먼 쪽 라인은 보이지 않아, 아웃은 상대가 공을 치지 않고 잡는지와 게임 점수가 맞아떨어지는지로 추정했습니다.</p></article></div></div></div>

    <details class="rally-details"><summary>판정 제외 ${excluded.length}개 · 이유와 영상 보기</summary><div class="rally-detail-list" id="near-excluded"></div></details>
    <details class="rally-details"><summary>경기 전 연습 ${warmup.length}개 · 집계에 넣지 않음</summary><div class="rally-detail-list" id="near-warmup"></div></details>
    <p class="rally-foot">2026.10.11 기준. 자동 판정 후보와 검수에서 추가한 타구를 공 궤적과 앞뒤 프레임으로 확인한 기록입니다. 소리를 들으며 본 검수가 아니라서 라인 콜은 반영되지 않았습니다. 선수 이름은 영상에서 확인하지 못해 상의 밝기로 표시했습니다.<br>조용한 타구가 몇 개 더 빠져 있을 수 있어 친 횟수는 조금 적게 나올 수 있습니다. 영상 탐색은 원본 영상 시점 기준입니다.</p>`;

  const video = document.getElementById('near-video'), lineBox = document.getElementById('near-line');
  let head = null;
  function drawLine() { TW = Math.max(300, Math.round(lineBox.clientWidth)); lineBox.innerHTML = lineSvg(); head = document.getElementById('near-head'); }
  const byId = new Map(data.shots.map(s => [s.id, s]));
  let selected = null, clipEnd = null, fPlayer = '', fKind = '', fOut = '';
  const pass = s => (!fPlayer || s.player === fPlayer) && (!fKind || s.kind === fKind) && (!fOut || group(s) === fOut);
  const badge = s => s.status === 'warmup' ? '연습' : s.status === 'excluded' ? '판정 제외' : OUT[s.outcome] ? OUT[s.outcome][0] : REST[s.outcome] || '';
  const badgeClass = s => s.status === 'match' && OUT[s.outcome] ? OUT[s.outcome][1] : '';
  const title = s => s.player ? `${name(s.player)}${s.kind ? ' · ' + kinds[s.kind] : ''}` : '선수 미확인';
  const row = s => `<button class="rally-event ${selected === s.id ? 'active' : ''}" data-shot="${s.id}"><time>${time(s.t)}</time><div><b>${s.player ? dot(s.player) + ' ' : ''}${escape(title(s))}</b><small>${escape((s.status === 'match' && s.outcome_note) || s.note || where(s))}</small></div><span class="rally-badge ${badgeClass(s)}">${badge(s)}</span></button>`;
  function render() {
    const list = match.filter(pass);
    document.getElementById('near-events').innerHTML = list.map(row).join('') || '<p class="rally-empty">이 조건에 맞는 타구가 없습니다.</p>';
    document.getElementById('near-count').textContent = `${list.length}번`;
    document.getElementById('near-excluded').innerHTML = excluded.map(row).join('');
    document.getElementById('near-warmup').innerHTML = warmup.map(row).join('');
    target.querySelectorAll('g.shot').forEach(g => { const s = byId.get(Number(g.dataset.shot)); g.classList.toggle('off', !pass(s)); g.classList.toggle('sel', selected === s.id); });
  }
  let replay = null;
  function clip(begin, end, text) {
    clipEnd = end; replay = () => clip(begin, end, text);
    const play = () => { video.currentTime = Math.max(0, begin); video.play().catch(() => {}); };
    if (video.readyState >= 1) play(); else video.addEventListener('loadedmetadata', play, {once: true});
    document.getElementById('near-now').textContent = text;
    document.getElementById('near-replay').hidden = false; render();
    video.scrollIntoView({behavior: 'smooth', block: 'center'});
  }
  function seek(s) { selected = s.id; clip(s.t - 3, s.t + 5, `${time(s.t)} · ${title(s)} · ${badge(s)}`); }
  function seekPoint(p) { selected = p.shot; clip((p.first_fault ?? p.t0) - 2, p.t1 + 2.5, `포인트 ${p.label} · ${time(p.t0)} · ${p.won ? '우리 득점' : '상대 득점'} · ${HOW[p.how]}${p.basis === 'inferred' ? ' (추정)' : ''}`); }
  target.addEventListener('click', e => {
    const shot = e.target.closest('[data-shot]'), p = e.target.closest('[data-player]'), k = e.target.closest('[data-kind]'), o = e.target.closest('[data-out]'), pt = e.target.closest('[data-point]');
    if (pt) seekPoint(points[Number(pt.dataset.point)]);
    if (o) { fOut = o.dataset.out; document.querySelectorAll('#near-fo button').forEach(x => x.setAttribute('aria-pressed', String(x === o))); render(); }
    if (shot) seek(byId.get(Number(shot.dataset.shot)));
    if (p) { fPlayer = p.dataset.player; document.querySelectorAll('#near-fp button').forEach(x => x.setAttribute('aria-pressed', String(x === p))); render(); }
    if (k) { fKind = k.dataset.kind; document.querySelectorAll('#near-fk button').forEach(x => x.setAttribute('aria-pressed', String(x === k))); render(); }
  });
  target.addEventListener('keydown', e => { const g = e.target.closest('g.shot'), r = e.target.closest('tr[data-point]'); if (!(e.key === 'Enter' || e.key === ' ')) return;
    if (g) { e.preventDefault(); seek(byId.get(Number(g.dataset.shot))); } else if (r) { e.preventDefault(); seekPoint(points[Number(r.dataset.point)]); } });
  document.getElementById('near-replay').addEventListener('click', () => { if (replay) replay(); });
  video.addEventListener('timeupdate', () => {
    head.removeAttribute('hidden'); head.setAttribute('x1', tx(video.currentTime)); head.setAttribute('x2', tx(video.currentTime));
    if (clipEnd !== null && video.currentTime >= clipEnd) { video.pause(); clipEnd = null; }
  });
  video.addEventListener('error', () => { const n = document.getElementById('near-now'); n.textContent = '영상을 불러오지 못했습니다. 영상 파일은 저장소에 올리지 않습니다 — 로컬에서 확인해주세요.'; n.classList.add('rally-flash'); });

  // ---------- 툴팁: 값이 먼저, 이름은 그 아래. 같은 내용이 목록·표에도 있다 ----------
  const tip = document.createElement('div'); tip.className = 'near-tip'; tip.hidden = true; document.body.appendChild(tip);
  function show(el, x, y) {
    let head, sub, p;
    if (el.dataset.tip) [head, sub, p] = el.dataset.tip.split('|');
    else { const s = byId.get(Number(el.dataset.shot)); head = `${kinds[s.kind]} · ${time(s.t)}${badge(s) ? ' · ' + badge(s) : ''}`; sub = `${name(s.player)} · ${where(s)}`; p = s.player; }
    tip.textContent = ''; const b = document.createElement('b'); b.textContent = head; const i = document.createElement('i'); i.className = p;
    const d = document.createElement('span'); d.textContent = sub; tip.append(b, i, d); tip.hidden = false;
    const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(x + 14, innerWidth - r.width - 8)) + 'px'; tip.style.top = Math.max(8, y - r.height - 12) + 'px';
  }
  const tipTarget = e => e.target.closest && (e.target.closest('g.shot') || e.target.closest('[data-tip]'));
  target.addEventListener('pointermove', e => { const el = tipTarget(e); if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; });
  target.addEventListener('pointerleave', () => { tip.hidden = true; });
  target.addEventListener('focusin', e => { const el = tipTarget(e); if (el) { const r = el.getBoundingClientRect(); show(el, r.left + r.width / 2, r.top); } });
  target.addEventListener('focusout', () => { tip.hidden = true; });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (Math.round(lineBox.clientWidth) !== TW) { drawLine(); render(); } }, 150); });
  drawLine(); render();
})();
