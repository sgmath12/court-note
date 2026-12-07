// 코트 노트 '통계' 탭: 클럽 경기 기록 올리기 + 개인별 승률.
// 저장소 = Supabase (stats/config.js 가 채워져 있을 때) 또는 체험 모드 (이 브라우저 localStorage).
// 같은 날짜 + 같은 사람들(팀 구성 무관) 경기가 이미 있으면 올리기 전에 보여 주고, '같은 경기'면 확인만 남긴다.
import { CONFIG } from './config.js';
import { initBoard } from './board.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = s => String(s || '').trim().replace(/\s+/g, ' ');
const today = () => new Date().toLocaleDateString('sv-SE');
const MIN_N = 3;                                     // 이보다 적게 친 사람은 승률을 '참고'로 표시

/* ---------- 저장소 ---------- */
function toUser(u) {
  if (!u) return null;
  const m = u.user_metadata || {};
  return { id: u.id, name: m.full_name || m.name || m.nickname || m.preferred_username || (u.email || '').split('@')[0] || '회원' };
}
async function liveApi() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb = createClient(CONFIG.url, CONFIG.anonKey, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } });
  return {
    mode: 'live',
    async user() { const { data } = await sb.auth.getSession(); return toUser(data.session?.user); },
    onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => cb(toUser(s?.user))); },
    async login(provider) {
      sessionStorage.setItem('cn-return', location.hash.slice(1) || 'feed');      // 로그인 뒤 같은 화면으로 (피드에서 눌렀으면 피드)
      await sb.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
    },
    async logout() { await sb.auth.signOut(); },
    async list() {
      const { data, error } = await sb.from('matches').select('*, confirmations(user_id)')
        .order('played_on', { ascending: false }).order('created_at', { ascending: false }).limit(5000);
      if (error) throw error; return data;
    },
    async add(m) { const { error } = await sb.from('matches').insert(m); if (error) throw error; },
    async confirm(id) { const { error } = await sb.from('confirmations').insert({ match_id: id }); if (error && error.code !== '23505') throw error; },
    async remove(id) { const { error } = await sb.from('matches').delete().eq('id', id); if (error) throw error; },
    // 게시판 (board.js): 글 목록에 댓글 수를 같이
    async posts() { const { data, error } = await sb.from('posts').select('*, comments(count)').order('created_at', { ascending: false }).limit(300); if (error) throw error;
      return data.map(p => ({ ...p, n_comments: p.comments?.[0]?.count ?? 0 })); },
    async addPost(r) { const { data, error } = await sb.from('posts').insert(r).select('id').single(); if (error) throw error; return data.id; },
    async removePost(id) { const { error } = await sb.from('posts').delete().eq('id', id); if (error) throw error; },
    async comments(pid) { const { data, error } = await sb.from('comments').select('*').eq('post_id', pid).order('created_at'); if (error) throw error; return data; },
    async addComment(r) { const { error } = await sb.from('comments').insert(r); if (error) throw error; },
    async removeComment(id) { const { error } = await sb.from('comments').delete().eq('id', id); if (error) throw error; },
  };
}
function demoApi() {
  const K = 'cn-demo-matches', U = 'cn-demo-user', subs = [];
  const load = () => JSON.parse(localStorage.getItem(K) || '[]'), save = v => localStorage.setItem(K, JSON.stringify(v));
  const me = () => JSON.parse(localStorage.getItem(U) || 'null');
  const L = k => JSON.parse(localStorage.getItem(k) || '[]'), S = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const fire = () => subs.forEach(f => f(me()));
  return {
    mode: 'demo',
    async user() { return me(); },
    onAuth(cb) { subs.push(cb); },
    async login(provider) { localStorage.setItem(U, JSON.stringify({ id: 'demo-' + provider, name: provider === 'kakao' ? '체험 회원(카카오)' : '체험 회원(구글)' })); fire(); },
    async logout() { localStorage.removeItem(U); fire(); },
    async list() { return load().sort((a, b) => b.played_on.localeCompare(a.played_on) || b.created_at.localeCompare(a.created_at)); },
    async add(m) { const u = me(); save([...load(), { ...m, id: crypto.randomUUID(), created_by: u.id, created_at: new Date().toISOString(), confirmations: [] }]); },
    async confirm(id) { const u = me(), v = load(), x = v.find(r => r.id === id); if (x && !x.confirmations.some(c => c.user_id === u.id)) x.confirmations.push({ user_id: u.id }); save(v); },
    async remove(id) { const u = me(); save(load().filter(r => !(r.id === id && r.created_by === u.id))); },
    async posts() { const c = L('cn-demo-comments'); return L('cn-demo-posts').map(p => ({ ...p, n_comments: c.filter(x => x.post_id === p.id).length })).reverse(); },
    async addPost(r) { const u = me(), v = L('cn-demo-posts'), id = crypto.randomUUID();
      v.push({ ...r, id, created_by: u.id, created_at: new Date().toISOString(), status: '접수', reply: null }); S('cn-demo-posts', v); return id; },
    async removePost(id) { const u = me(); S('cn-demo-posts', L('cn-demo-posts').filter(r => !(r.id === id && r.created_by === u.id))); S('cn-demo-comments', L('cn-demo-comments').filter(c => c.post_id !== id)); },
    async comments(pid) { return L('cn-demo-comments').filter(c => c.post_id === pid); },
    async addComment(r) { const u = me(), v = L('cn-demo-comments'); v.push({ ...r, id: crypto.randomUUID(), created_by: u.id, created_at: new Date().toISOString() }); S('cn-demo-comments', v); },
    async removeComment(id) { const u = me(); S('cn-demo-comments', L('cn-demo-comments').filter(c => !(c.id === id && c.created_by === u.id))); },
  };
}

/* ---------- 상태 ---------- */
let api, user = null, all = [], focus = null;
const view = { kind: 'all', period: 'all', sort: 'rate' };

const names = m => [...m.team_a, ...m.team_b];
const keyOf = m => [...names(m)].sort((a, b) => a.localeCompare(b, 'ko')).join('|');
const won = (m, name) => (m.score_a > m.score_b ? m.team_a : m.team_b).includes(name);

function filtered() {
  const cut = view.period === 'year' ? `${new Date().getFullYear()}-01-01` : view.period === '90' ? new Date(Date.now() - 90 * 864e5).toLocaleDateString('sv-SE') : '';
  return all.filter(m => (view.kind === 'all' || m.kind === view.kind) && (!cut || m.played_on >= cut));
}
function table(ms) {
  const P = new Map();
  const get = n => P.get(n) || (P.set(n, { name: n, n: 0, w: 0, gf: 0, ga: 0, recent: [], partners: new Map(), opps: new Map() }), P.get(n));
  for (const m of [...ms].reverse()) {                      // 오래된 것부터 → recent 끝이 최신
    for (const [mine, theirs, sf, sa] of [[m.team_a, m.team_b, m.score_a, m.score_b], [m.team_b, m.team_a, m.score_b, m.score_a]]) {
      const win = sf > sa;
      for (const n of mine) {
        const p = get(n); p.n++; p.w += win; p.gf += sf; p.ga += sa; p.recent.push(win);
        for (const q of mine) if (q !== n) { const r = p.partners.get(q) || { n: 0, w: 0 }; r.n++; r.w += win; p.partners.set(q, r); }
        for (const q of theirs) { const r = p.opps.get(q) || { n: 0, w: 0 }; r.n++; r.w += win; p.opps.set(q, r); }
      }
    }
  }
  return [...P.values()];
}

/* ---------- 그리기 ---------- */
function renderAuth() {                               // 로그인 버튼은 머리 막대 오른쪽 하나뿐 (initTopAuth) — 여기선 올리기만 켜고 끈다
  $('rSubmit').disabled = !user;
  $('rNeed').hidden = !!user;
}
function renderTable() {
  const rows = table(filtered());
  const by = { rate: (a, b) => (b.n >= MIN_N) - (a.n >= MIN_N) || b.w / b.n - a.w / a.n || b.n - a.n,
               n: (a, b) => b.n - a.n || b.w / b.n - a.w / a.n, name: (a, b) => a.name.localeCompare(b.name, 'ko') }[view.sort];
  rows.sort(by);
  if (!rows.length) { $('rTable').innerHTML = `<p class="empty">아직 올라온 경기가 없습니다. 오른쪽에서 첫 경기를 올려 주세요.</p>`; return; }
  let rank = 0;
  $('rTable').innerHTML = `<table class="rt"><thead><tr><th>#</th><th>이름</th><th class="r">경기</th><th class="r">승-패</th><th>승률</th><th class="r hide-s">게임 득실</th><th class="hide-s">최근 5</th></tr></thead><tbody>${rows.map(p => {
    const few = p.n < MIN_N, rate = p.w / p.n; if (!few) rank++;
    return `<tr class="${few ? 'few' : ''}${focus === p.name ? ' on' : ''}" data-name="${esc(p.name)}" tabindex="0">
      <td class="num">${few ? '–' : rank}</td><td><b>${esc(p.name)}</b>${few ? '<small> 참고</small>' : ''}</td><td class="r num">${p.n}</td><td class="r">${p.w}-${p.n - p.w}</td>
      <td><div class="rate"><span style="width:${(rate * 100).toFixed(0)}%"></span></div><span class="num">${Math.round(rate * 100)}%</span></td>
      <td class="r hide-s">${p.gf - p.ga > 0 ? '+' : ''}${p.gf - p.ga}</td>
      <td class="hide-s"><span class="form">${p.recent.slice(-5).map(w => `<i class="${w ? 'w' : 'l'}" title="${w ? '승' : '패'}"></i>`).join('')}</span></td></tr>`; }).join('')}</tbody></table>
    <p class="note">승률 순위는 ${MIN_N}경기 이상 친 사람만 매깁니다. 이름을 누르면 파트너별·상대별 기록이 나옵니다.</p>`;
  $('rTable').querySelectorAll('tr[data-name]').forEach(tr => {
    const go = () => { focus = tr.dataset.name; renderTable(); renderDetail(); $('rDetail').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    tr.addEventListener('click', go); tr.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  });
}
function renderDetail() {
  const box = $('rDetailWrap'); const p = focus && table(filtered()).find(x => x.name === focus);
  if (!p) { box.hidden = true; return; }
  box.hidden = false;
  const list = (m, label) => [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 8)
    .map(([q, r]) => `<tr><td>${esc(q)}</td><td class="r num">${r.n}</td><td class="r">${r.w}-${r.n - r.w}</td><td class="r num">${Math.round(r.w / r.n * 100)}%</td></tr>`).join('') || `<tr><td colspan="4" class="empty">${label} 기록 없음</td></tr>`;
  const mine = filtered().filter(m => names(m).includes(p.name)).slice(0, 10);
  $('rDetail').innerHTML = `<div class="dhead"><h2 class="sec">${esc(p.name)}</h2><button type="button" class="ghost" id="rClose">닫기</button></div>
    <div class="figs dark"><div><span class="num">${Math.round(p.w / p.n * 100)}%</span><span>승률</span></div><div><span class="num">${p.w}-${p.n - p.w}</span><span>승-패</span></div>
      <div><span class="num">${p.gf}:${p.ga}</span><span>게임 득실</span></div><div><span class="num">${p.recent.slice(-5).filter(Boolean).length}/${Math.min(5, p.n)}</span><span>최근 5경기 승</span></div></div>
    <div class="two" style="margin-top:28px">
      <div><h3 class="h3">파트너별 (복식)</h3><table class="rt sm"><thead><tr><th>파트너</th><th class="r">경기</th><th class="r">승-패</th><th class="r">승률</th></tr></thead><tbody>${list(p.partners, '복식')}</tbody></table></div>
      <div><h3 class="h3">상대별</h3><table class="rt sm"><thead><tr><th>상대</th><th class="r">경기</th><th class="r">승-패</th><th class="r">승률</th></tr></thead><tbody>${list(p.opps, '상대')}</tbody></table></div>
    </div>
    <h3 class="h3" style="margin-top:28px">최근 경기</h3>${matchList(mine, p.name)}`;
  $('rClose').addEventListener('click', () => { focus = null; renderTable(); renderDetail(); });
  bindList($('rDetail'));
}
function matchCard(m, who) {
  const aw = m.score_a > m.score_b, conf = (m.confirmations || []).length;
  const side = (t, w) => `<span class="${w ? 'win' : ''}">${t.map(n => n === who ? `<u>${esc(n)}</u>` : esc(n)).join(' · ')}</span>`;
  const mineUp = user && m.created_by === user.id;
  return `<li class="mc"><span class="d">${esc(m.played_on.slice(5).replace('-', '/'))}<small>${m.kind === 'singles' ? '단식' : '복식'}</small></span>
    <span class="t">${side(m.team_a, aw)}<b class="sc num">${m.score_a}:${m.score_b}</b>${side(m.team_b, !aw)}</span>
    <span class="meta">${m.uploader_name ? `${esc(m.uploader_name)} 올림` : ''}${conf ? ` · <em>${conf}명 확인</em>` : ''}${mineUp ? ` <button type="button" class="del" data-del="${esc(m.id)}">지우기</button>` : ''}</span></li>`;
}
const matchList = (ms, who) => ms.length ? `<ul class="ml">${ms.map(m => matchCard(m, who)).join('')}</ul>` : `<p class="empty">경기가 없습니다.</p>`;
function bindList(root) {
  root.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('이 경기를 지울까요?')) return;
    await api.remove(b.dataset.del).catch(err); await refresh();
  }));
}
function renderRecent() { $('rRecent').innerHTML = matchList(filtered().slice(0, 20)); bindList($('rRecent')); }
function renderNames() { $('rNames').innerHTML = [...new Set(all.flatMap(names))].sort((a, b) => a.localeCompare(b, 'ko')).map(n => `<option value="${esc(n)}">`).join(''); }
function renderAll() { renderTable(); renderDetail(); renderRecent(); renderNames(); }
async function refresh() { try { all = await api.list(); } catch (e) { err(e); } renderAll(); }
function err(e) { console.error(e); const box = $('rMsg'); box.textContent = '문제가 생겼습니다: ' + (e?.message || e); box.className = 'msgline bad'; }
function say(t) { const box = $('rMsg'); box.textContent = t; box.className = 'msgline ok'; }

/* ---------- 올리기 ---------- */
function readForm() {
  const kind = document.querySelector('input[name=rKind]:checked').value, two = kind === 'doubles';
  const A = [clean($('rA1').value), two ? clean($('rA2').value) : null].filter(x => x !== null);
  const B = [clean($('rB1').value), two ? clean($('rB2').value) : null].filter(x => x !== null);
  const sa = Number($('rSA').value), sb = Number($('rSB').value);
  if (!$('rDate').value) return '날짜를 넣어 주세요.';
  if ([...A, ...B].some(n => !n)) return '이름을 모두 넣어 주세요.';
  if ([...A, ...B].some(n => n.length > 20)) return '이름은 20자까지 됩니다.';
  if (new Set([...A, ...B]).size !== A.length + B.length) return '같은 이름이 두 번 들어갔습니다.';
  if (![sa, sb].every(v => Number.isInteger(v) && v >= 0 && v <= 99) || $('rSA').value === '' || $('rSB').value === '') return '스코어를 숫자로 넣어 주세요.';
  if (sa === sb) return '비긴 스코어는 올릴 수 없습니다. 타이브레이크까지 친 결과로 넣어 주세요.';
  return { played_on: $('rDate').value, kind, team_a: A, team_b: B, score_a: sa, score_b: sb, note: clean($('rNote').value) || null, uploader_name: user?.name?.slice(0, 40) || null };
}
async function submit(m) {
  try { await api.add(m); } catch (e) { err(e); return; }
  $('rDup').hidden = true; $('rForm').reset(); $('rDate').value = m.played_on; setKind(m.kind);
  say('올렸습니다.'); await refresh();
}
const teamKey = t => [...t].sort((a, b) => a.localeCompare(b, 'ko')).join('|');
function likeness(m, x) {
  const sameTeams = (teamKey(m.team_a) === teamKey(x.team_a) && teamKey(m.team_b) === teamKey(x.team_b)) || (teamKey(m.team_a) === teamKey(x.team_b) && teamKey(m.team_b) === teamKey(x.team_a));
  if (!sameTeams) return '팀 구성이 달라요. 같은 날 파트너를 바꿔 또 친 경기일 수 있어요.';
  const flip = teamKey(m.team_a) === teamKey(x.team_b), sa = flip ? m.score_b : m.score_a, sb = flip ? m.score_a : m.score_b;
  return sa === x.score_a && sb === x.score_b ? '팀과 스코어가 똑같아요. 같은 경기로 보여요.' : '팀은 같은데 스코어가 달라요.';
}
function showDup(m, same) {
  const box = $('rDup'); box.hidden = false;
  box.innerHTML = `<h3 class="h3">이미 올라온 경기가 있어요</h3><p>${esc(m.played_on)}에 같은 사람들이 친 경기가 ${same.length}개 올라와 있습니다. 같은 경기면 '이 경기예요'를 눌러 주세요. 새로 올리지 않고 확인만 남깁니다.</p>
    <ul class="ml">${same.map(x => matchCard(x).replace('</li>', `<span class="pick"><button type="button" data-same="${esc(x.id)}">이 경기예요</button> <small class="hint">${likeness(m, x)}</small></span></li>`)).join('')}</ul>
    <div class="row2"><button type="button" class="primary" id="rForce">다른 경기예요, 올릴게요</button><button type="button" class="ghost" id="rCancel">취소</button></div>`;
  box.querySelectorAll('[data-same]').forEach(b => b.addEventListener('click', async () => {
    const x = same.find(r => r.id === b.dataset.same);
    if (x.created_by === user.id) { say('직접 올린 경기라 그대로 둡니다.'); }
    else { try { await api.confirm(x.id); say('같은 경기로 확인을 남겼습니다.'); } catch (e) { err(e); return; } }
    box.hidden = true; await refresh();
  }));
  $('rForce').addEventListener('click', () => submit(m));
  $('rCancel').addEventListener('click', () => { box.hidden = true; });
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function setKind(k) {
  document.querySelector(`input[name=rKind][value=${k}]`).checked = true;
  const two = k === 'doubles'; $('rA2').hidden = $('rB2').hidden = !two; $('rA2').required = $('rB2').required = two;
}

/* ---------- 시작 ---------- */
/* ---------- 머리 막대 오른쪽 로그인 (모든 화면에서 같은 로그인) ---------- */
function initTopAuth(api) {
  const box = $('hAuth');
  const draw = u => {
    box.innerHTML = u
      ? `<button type="button" class="hbtn" aria-haspopup="true" aria-expanded="false">${esc(u.name)} 님</button><div class="hmenu" hidden><button type="button" data-out>로그아웃</button></div>`
      : `<button type="button" class="hbtn" aria-haspopup="true" aria-expanded="false">로그인</button><div class="hmenu" hidden>
          <button type="button" class="kakao" data-p="kakao">카카오로 로그인</button><button type="button" class="google" data-p="google">구글로 로그인</button>
          ${api.mode === 'demo' ? '<small>체험 모드: 이 브라우저에만 저장돼요</small>' : ''}</div>`;
    const b = box.querySelector('.hbtn'), m = box.querySelector('.hmenu');
    b.onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; b.setAttribute('aria-expanded', !m.hidden); };
    m.querySelectorAll('[data-p]').forEach(x => x.onclick = () => api.login(x.dataset.p).catch(console.error));
    m.querySelector('[data-out]')?.addEventListener('click', () => api.logout());
  };
  document.addEventListener('click', e => { if (!box.contains(e.target)) { const m = box.querySelector('.hmenu'); if (m) m.hidden = true; } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = box.querySelector('.hmenu'); if (m) m.hidden = true; } });
  api.user().then(draw); api.onAuth(draw);
}
export async function start() {
  api = CONFIG.url && CONFIG.anonKey ? await liveApi().catch(e => { err(e); return demoApi(); }) : demoApi();
  $('rDemo').hidden = api.mode !== 'demo';
  $('rDate').value = today(); setKind('doubles');
  document.querySelectorAll('input[name=rKind]').forEach(r => r.addEventListener('change', () => setKind(r.value)));
  for (const [id, k] of [['rKindF', 'kind'], ['rPeriod', 'period'], ['rSort', 'sort']]) $(id).addEventListener('change', e => { view[k] = e.target.value; renderAll(); });
  $('rForm').addEventListener('submit', async e => {
    e.preventDefault(); $('rMsg').textContent = '';
    if (!user) { err('로그인해 주세요.'); return; }
    const m = readForm(); if (typeof m === 'string') { err(m); return; }
    await refresh();                                                    // 방금 다른 사람이 올렸을 수도 있으니 최신으로 비교
    const same = all.filter(x => x.played_on === m.played_on && keyOf(x) === keyOf(m));
    if (same.length) showDup(m, same); else submit(m);
  });
  initBoard(api); initTopAuth(api);
  user = await api.user(); renderAuth();
  api.onAuth(u => { user = u; renderAuth(); renderRecent(); });
  await refresh();
  const back = sessionStorage.getItem('cn-return');
  if (back) { sessionStorage.removeItem('cn-return'); window.courtNote?.open(back); }
}
