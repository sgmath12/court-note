// 코트 노트 '게시판': 요청·오류·영상 분석 부탁·자유 글. 글과 댓글은 누구나 보고, 쓰기는 로그인한 회원, 지우기는 쓴 사람만.
// 운영자는 Supabase 대시보드(posts 표)에서 status·reply 를 적는다 → 글에 '보는 중'·'완료'와 운영자 답이 붙는다.
// 저장소는 stats.js 가 만든 api 를 같이 쓴다 (같은 로그인). 주소: #board (목록) · #board/<글 id> (글 보기)
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const br = s => esc(s).replace(/\n/g, '<br>');
const KINDS = ['요청', '오류', '영상 분석', '자유'];
const ST = { '접수': 'new', '보는 중': 'doing', '완료': 'done', '보류': 'hold' };
const when = iso => { const d = new Date(iso), now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : `${d.getMonth() + 1}/${d.getDate()}`; };

export function initBoard(api) {
  let user = null, posts = [], kind = '전체';
  const msg = (id, t, ok) => { const b = $(id); b.textContent = t; b.className = 'msgline ' + (ok ? 'ok' : 'bad'); };

  function drawList() {
    const list = posts.filter(p => kind === '전체' || p.kind === kind);
    $('bKinds').innerHTML = ['전체', ...KINDS].map(k => `<button type="button" aria-pressed="${k === kind}" data-k="${k}">${k}</button>`).join('');
    $('bList').innerHTML = list.length ? list.map(p => `<li><a href="#board/${esc(p.id)}">
        <span class="bk">${esc(p.kind)}</span><b>${esc(p.title)}</b>${p.n_comments ? `<span class="bc">댓글 ${p.n_comments}</span>` : ''}
        ${p.status !== '접수' ? `<span class="qs s-${ST[p.status]}">${esc(p.status)}</span>` : ''}
        <small>${esc(p.author_name || '회원')} · ${when(p.created_at)}</small></a></li>`).join('')
      : `<li class="empty">${kind === '전체' ? '아직 글이 없어요. 첫 글을 남겨 주세요.' : `'${kind}' 글이 없어요.`}</li>`;
  }
  async function load() {
    try { posts = await api.posts(); } catch (e) { msg('bMsg', '불러오지 못했습니다: ' + (e.message || e)); }
    drawList();
  }
  function drawAuth() {
    $('bForm').hidden = !user; $('bNeed').hidden = !!user;
    $('cForm').hidden = !user; $('cNeed').hidden = !!user;
  }
  async function openPost(id) {
    if (!posts.length) await load();
    const p = posts.find(x => x.id === id);
    $('bListView').hidden = true; $('bPost').hidden = false;
    if (!p) { $('bPostBody').innerHTML = '<p class="empty">지워졌거나 없는 글이에요.</p>'; $('bComments').innerHTML = ''; return; }
    const mine = user && p.created_by === user.id;
    $('bPostBody').innerHTML = `<div class="qh"><span class="bk">${esc(p.kind)}</span><span class="qs s-${ST[p.status] || 'new'}">${esc(p.status)}</span>
        <span>${esc(p.author_name || '회원')}</span><time>${esc(p.created_at.slice(0, 10))}</time>${mine ? '<button type="button" class="del" id="bDel">글 지우기</button>' : ''}</div>
      <h2>${esc(p.title)}</h2><p>${br(p.body)}</p>${p.reply ? `<p class="reply"><b>운영자 답</b> ${br(p.reply)}</p>` : ''}`;
    $('bDel')?.addEventListener('click', async () => {
      if (!confirm('이 글을 지울까요? 댓글도 같이 지워져요.')) return;
      try { await api.removePost(p.id); } catch (e) { return msg('cMsg', e.message || e); }
      posts = posts.filter(x => x.id !== p.id); location.hash = 'board';
    });
    $('cForm').dataset.pid = p.id;
    drawComments(p.id);
  }
  async function drawComments(pid) {
    let cs = [];
    try { cs = await api.comments(pid); } catch (e) { msg('cMsg', '댓글을 불러오지 못했습니다: ' + (e.message || e)); }
    $('bComments').innerHTML = cs.length ? cs.map(c => `<li><div class="qh"><b>${esc(c.author_name || '회원')}</b><time>${when(c.created_at)}</time>
        ${user && c.created_by === user.id ? `<button type="button" class="del" data-del="${esc(c.id)}">지우기</button>` : ''}</div><p>${br(c.body)}</p></li>`).join('')
      : '<li class="empty">아직 댓글이 없어요.</li>';
    $('bComments').querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('이 댓글을 지울까요?')) return;
      try { await api.removeComment(b.dataset.del); } catch (e) { msg('cMsg', e.message || e); }
      const p = posts.find(x => x.id === pid); if (p) p.n_comments = Math.max(0, p.n_comments - 1);
      drawComments(pid);
    }));
  }
  function route() {
    const [h0, h1] = location.hash.slice(1).split('/');
    if (h0 !== 'board') return;
    if (h1) openPost(h1);
    else { $('bPost').hidden = true; $('bListView').hidden = false; load(); }
  }

  $('bKinds').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { kind = b.dataset.k; drawList(); } });
  $('bKind').innerHTML = KINDS.map(k => `<option>${k}</option>`).join('');
  $('bBody').addEventListener('input', () => { $('bCount').textContent = `${$('bBody').value.length} / 4000`; });
  $('bNew').addEventListener('click', () => { if (!user) { setTimeout(() => document.querySelector('#hAuth .hbtn')?.click()); return; } $('bFormBox').hidden = !$('bFormBox').hidden; if (!$('bFormBox').hidden) $('bTitle').focus(); });
  $('bForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!user) return msg('bMsg', '로그인해 주세요 (오른쪽 위).');
    const title = $('bTitle').value.trim(), body = $('bBody').value.trim();
    if (title.length < 2) return msg('bMsg', '제목을 적어 주세요.');
    if (body.length < 2) return msg('bMsg', '내용을 적어 주세요.');
    let id;
    try { id = await api.addPost({ kind: $('bKind').value, title, body, author_name: user.name.slice(0, 40) }); }
    catch (err) { return msg('bMsg', '올리지 못했습니다: ' + (err.message || err)); }
    $('bForm').reset(); $('bCount').textContent = '0 / 4000'; $('bFormBox').hidden = true; msg('bMsg', '올렸어요.', true);
    await load(); if (id) location.hash = `board/${id}`;
  });
  $('cForm').addEventListener('submit', async e => {
    e.preventDefault();
    const body = $('cBody').value.trim(), pid = $('cForm').dataset.pid;
    if (!user) return msg('cMsg', '로그인해 주세요 (오른쪽 위).');
    if (!body) return;
    try { await api.addComment({ post_id: pid, body, author_name: user.name.slice(0, 40) }); }
    catch (err) { return msg('cMsg', '올리지 못했습니다: ' + (err.message || err)); }
    $('cBody').value = ''; msg('cMsg', '', true);
    const p = posts.find(x => x.id === pid); if (p) p.n_comments++;
    drawComments(pid);
  });
  $('bDemo').hidden = api.mode !== 'demo';
  addEventListener('hashchange', route);
  api.user().then(u => { user = u; drawAuth(); route(); });
  api.onAuth(u => { user = u; drawAuth(); route(); });
}
