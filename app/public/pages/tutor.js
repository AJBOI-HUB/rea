import { api, toast, escapeHtml, renderMarkdownish, fmtDate, spinner } from '../app.js';

export default async function (root) {
  root.innerHTML = `<section>${spinner()}</section>`;
  let courses = [];
  try { ({ courses } = await api('/api/courses?scope=mine')); } catch { /* ok */ }
  let convId = null;
  root.innerHTML = `
  <section>
    <div class="row between wrap"><h1>AI Tutor</h1><button class="btn sm ghost" id="newConv">＋ New conversation</button></div>
    <p class="muted small">Answers are grounded in your uploaded materials with page citations when available. ${window.__BOOT.ai ? 'AI provider connected.' : 'AI not configured — the tutor replies with quoted material excerpts (offline mode).'}</p>
    <div class="grid c2x3" style="grid-template-columns:1fr">
      <div class="card" id="convListCard" style="order:2">
        <h3>Conversations</h3><div id="convList"></div>
      </div>
      <div class="card" style="order:1">
        <div class="row between wrap">
          <div style="flex:1">
            <label for="courseSel" style="margin:0">Tutor context (course)</label>
            <select id="courseSel" style="max-width:340px"><option value="">All my materials</option>${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.code)}</option>`).join('')}</select>
          </div>
        </div>
        <div class="chat-box" id="chat" style="margin-top:12px"></div>
        <div class="row" style="gap:8px;margin-top:10px">
          <input id="msgInput" placeholder="Ask about any concept in your material…" aria-label="Your question">
          <button class="btn" id="sendBtn">Send</button>
        </div>
        <div class="chips" style="margin-top:8px">
          ${['Explain this topic simply', 'Give me 3 practice questions', 'Summarize my material', 'What are common exam traps?'].map((s) => `<button class="chip" data-suggest="${escapeHtml(s)}">${s}</button>`).join('')}
        </div>
      </div>
    </div>
  </section>`;
  const chat = $('#chat', root);
  const addMsg = (role, content, citations = []) => {
    const div = document.createElement('div');
    div.className = `msg ${role === 'user' ? 'user' : 'bot'}`;
    div.innerHTML = `${renderMarkdownish(content)}${citations.length ? `<span class="cite">📎 ${citations.map((c) => `${c.page ? `p.${c.page}` : 'chunk'}: ${escapeHtml(c.excerpt.slice(0, 90))}…`).join(' · ')}</span>` : ''}`;
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
  };
  const loadConvs = async () => {
    try {
      const { conversations } = await api('/api/tutor/conversations');
      $('#convList', root).innerHTML = conversations.length ? conversations.map((c) => `
        <div class="list-item"><div style="flex:1"><a href="javascript:void 0" data-conv="${c.id}"><strong class="small">${escapeHtml(c.title)}</strong></a>
        <div class="muted small">${c.code || ''} · ${c.messages} messages · ${fmtDate(c.updated_at)}</div></div>
        <button class="btn sm danger" data-delconv="${c.id}">✕</button></div>`).join('')
        : '<p class="muted small">No conversations yet — ask your first question.</p>';
    } catch { /* noop */ }
  };
  const openConv = async (id) => {
    convId = id;
    try {
      const d = await api(`/api/tutor/conversations/${id}`);
      if (d.course) $('#courseSel', root).value = d.course.id;
      chat.innerHTML = '';
      for (const m of d.messages) addMsg(m.role === 'user' ? 'user' : 'bot', m.content, m.citations);
    } catch (e) { toast(e.message, 'err'); }
  };
  const send = async (text) => {
    if (!text.trim()) return;
    addMsg('user', text);
    $('#msgInput', root).value = '';
    const thinking = document.createElement('div');
    thinking.className = 'msg bot';
    thinking.innerHTML = '<span class="spinner"></span> thinking…';
    chat.appendChild(thinking);
    chat.scrollTop = chat.scrollHeight;
    try {
      if (!convId) {
        const out = await api('/api/tutor/conversations', { method: 'POST', body: { course_id: $('#courseSel', root).value || undefined, title: text.slice(0, 60) } });
        convId = out.conversation_id;
        if ($('#courseSel', root).value) await api(`/api/tutor/conversations/${convId}`, { method: 'PUT' }).catch(() => {});
      }
      const out = await api(`/api/tutor/conversations/${convId}/messages`, { method: 'POST', body: { content: text } });
      thinking.remove();
      addMsg('bot', out.reply, out.citations);
      loadConvs();
    } catch (e) {
      thinking.remove();
      addMsg('bot', `⚠ ${e.message}`);
    }
  };
  $('#sendBtn', root).onclick = () => send($('#msgInput', root).value);
  $('#msgInput', root).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send($('#msgInput', root).value); } });
  $('#newConv', root).onclick = () => { convId = null; chat.innerHTML = ''; toast('New conversation started'); };
  $('#convListCard', root).addEventListener('click', async (e) => {
    const del = e.target.closest('[data-delconv]');
    const open = e.target.closest('[data-conv]');
    if (del) { await api(`/api/tutor/conversations/${del.dataset.delconv}`, { method: 'DELETE' }); loadConvs(); if (convId === del.dataset.delconv) { convId = null; chat.innerHTML = ''; } }
    if (open) openConv(open.dataset.conv);
  });
  root.addEventListener('click', (e) => { const s = e.target.closest('[data-suggest]'); if (s) send(s.dataset.suggest); });
  // If a course is chosen later, update the conversation's course on first message.
  loadConvs();
  addMsg('bot', `👋 Hi${window.__BOOT.user ? ', ' + escapeHtml(window.__BOOT.user.name.split(' ')[0]) : ''}! I'm your AI tutor. Ask me to explain a concept from your uploaded material, quiz you, or summarize a topic. Pick a course above for focused answers${window.__BOOT.ai ? '' : ' (AI is offline here — I quote your material directly)'}.`);
}
