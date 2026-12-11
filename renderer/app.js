// InterviewMate - renderer logic
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let settings = {};
let listening = false;
let sysListener = null;
let micListener = null;
let session = newSession();
let pendingQ = '';        // interviewer text not answered yet
let pendingCard = null;   // card showing pendingQ
let answerTimer = null;
const streams = new Map(); // requestId -> { el, item, text, onDone }

// ---------------- Session ----------------
function newSession() {
  return { id: uid(), title: '', startedAt: Date.now(), items: [] };
}
async function persist() {
  if (!session.items.length) return;
  if (!session.title) session.title = (session.items[0].q || 'Session').slice(0, 60);
  await window.api.saveSession(session);
}

// ---------------- UI helpers ----------------
function setStatus(kind, text) {
  const el = $('#status');
  el.className = 'status ' + (kind || '');
  $('#statusText').textContent = text;
}
function banner(msg, isErr) {
  const b = $('#banner');
  if (!msg) { b.hidden = true; return; }
  b.textContent = msg;
  b.className = 'banner' + (isErr ? ' err' : '');
  b.hidden = false;
  clearTimeout(banner.t);
  banner.t = setTimeout(() => (b.hidden = true), isErr ? 9000 : 5000);
}
function showView(name) {
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === name));
  $$('.view').forEach((v) => (v.hidden = v.id !== 'view-' + name));
  if (name === 'history') loadHistory();
}
function scrollFeed(feed = $('#feed')) { feed.scrollTop = feed.scrollHeight; }

function makeCard(feed, { q, a = '', you = '', partial = false, tag = 'Q', img = null }) {
  $('#empty')?.remove();
  const card = document.createElement('div');
  card.className = 'qa' + (img ? ' shot' : '');
  card.innerHTML = `
    <div class="q ${partial ? 'partial' : ''}"><span class="tag">${tag}</span><span class="qt"></span></div>
    ${img ? `<img src="${img}" alt="screenshot" />` : ''}
    <div class="a"></div>
    <div class="you" hidden></div>
    <div class="tools" hidden>
      <button data-act="copy">Copy</button>
      <button data-act="shorter">Shorter</button>
      <button data-act="redo">Regenerate</button>
    </div>`;
  card.querySelector('.qt').textContent = q;
  card.querySelector('.a').innerHTML = renderMarkdown(a);
  if (you) { const y = card.querySelector('.you'); y.hidden = false; y.textContent = 'You: ' + you; }
  feed.appendChild(card);
  scrollFeed(feed);
  return card;
}

// ---------------- Answering ----------------
function historyForPrompt() {
  return session.items.filter((i) => i.kind === 'qa' && i.a).map((i) => ({ q: i.q, a: i.a }));
}

function ask(question, { card = null, extra = '' } = {}) {
  question = question.trim();
  if (!question) return;
  if (!settings.hasApiKey) { banner('Pehle Settings mein OpenAI API key daalo.', true); showView('settings'); return; }
  const feed = $('#feed');
  card = card || makeCard(feed, { q: question });
  card.querySelector('.q').classList.remove('partial');
  card.querySelector('.qt').textContent = question;
  const aEl = card.querySelector('.a');
  aEl.innerHTML = '';
  aEl.classList.add('thinking');
  card.querySelector('.tools').hidden = true;

  let item = card._item;
  if (!item) {
    item = { id: uid(), kind: 'qa', q: question, a: '', you: '', ts: Date.now() };
    session.items.push(item);
    card._item = item;
  }
  item.q = question;

  const requestId = uid();
  streams.set(requestId, {
    el: aEl, item, text: '',
    onDone: (text) => {
      item.a = text;
      aEl.classList.remove('thinking');
      bindTools(card, item);
      persist();
    }
  });
  setStatus('thinking', 'Answering…');
  window.api.answer(requestId, question + extra, historyForPrompt().filter((h) => h.q !== question));
}

function bindTools(card, item) {
  const tools = card.querySelector('.tools');
  tools.hidden = false;
  tools.onclick = (e) => {
    const act = e.target.dataset.act;
    if (act === 'copy') navigator.clipboard.writeText(item.a);
    if (act === 'redo') ask(item.q, { card });
    if (act === 'shorter') ask(item.q, { card, extra: '\n(Answer again in at most 2 short sentences.)' });
  };
}

window.api.onDelta(({ requestId, delta }) => {
  const s = streams.get(requestId);
  if (!s) return;
  s.text += delta;
  s.el.innerHTML = renderMarkdown(s.text);
  scrollFeed(s.el.closest('.feed'));
});
window.api.onDone(({ requestId, text, aborted }) => {
  const s = streams.get(requestId);
  if (!s) return;
  streams.delete(requestId);
  s.onDone(text);
  if (aborted) {
    s.el.classList.remove('thinking');
    if (!text) { s.el.textContent = '(stopped)'; s.el.classList.add('stopped'); }
  }
  setStatus(listening ? 'listening' : '', listening ? 'Listening' : 'Idle');
});
window.api.onError(({ requestId, error }) => {
  const s = streams.get(requestId);
  if (s) { s.el.classList.remove('thinking'); s.el.textContent = '⚠ ' + error; streams.delete(requestId); }
  banner(error, true);
  setStatus('error', 'Error');
});

// ---------------- Stop ----------------
function stopAll() {
  for (const id of streams.keys()) window.api.cancel(id);
  clearTimeout(answerTimer);
  setStatus(listening ? 'listening' : '', listening ? 'Listening' : 'Idle');
}
setInterval(() => { $('#btnStop').hidden = streams.size === 0; }, 250);

// ---------------- Live listening ----------------
function scheduleAnswer() {
  clearTimeout(answerTimer);
  if (!settings.autoAnswer) return;
  answerTimer = setTimeout(() => {
    if (sysListener && sysListener.speaking) return scheduleAnswer(); // interviewer still talking
    fireAnswer();
  }, 250);
}
function fireAnswer() {
  clearTimeout(answerTimer);
  const q = pendingQ.trim();
  if (!q) return;
  const card = pendingCard;
  pendingQ = ''; pendingCard = null;
  ask(q, { card });
}

async function onInterviewerAudio(blob, mime) {
  const buf = await blob.arrayBuffer();
  const res = await window.api.transcribe(buf, mime);
  if (res.error) { banner(res.error, true); return; }
  const text = cleanTranscript(res.text);
  if (!text) return;
  pendingQ = (pendingQ + ' ' + text).trim();
  if (!pendingCard) pendingCard = makeCard($('#feed'), { q: pendingQ, partial: true });
  else pendingCard.querySelector('.qt').textContent = pendingQ;
  scrollFeed();
  scheduleAnswer();
}

async function onMicAudio(blob, mime) {
  const res = await window.api.transcribe(await blob.arrayBuffer(), mime);
  const text = cleanTranscript(res.text || '');
  if (!text) return;
  const last = [...session.items].reverse().find((i) => i.kind === 'qa');
  if (!last) return;
  last.you = (last.you + ' ' + text).trim();
  const card = $$('#feed .qa').find((c) => c._item === last);
  if (card) { const y = card.querySelector('.you'); y.hidden = false; y.textContent = 'You: ' + last.you; }
  persist();
}

// Whisper-style models sometimes hallucinate on near-silence.
function cleanTranscript(t) {
  t = (t || '').trim();
  const junk = /^(thank you\.?|thanks for watching!?|you|bye\.?|\.|okay\.?)$/i;
  return junk.test(t) ? '' : t;
}

async function startListening() {
  if (!settings.hasApiKey) { banner('Pehle Settings mein OpenAI API key daalo.', true); showView('settings'); return; }
  try {
    if (settings.captureSystem) {
      const s = await getSystemAudioStream();
      sysListener = new Listener(s, {
        name: 'interviewer', silenceMs: settings.silenceMs,
        onUtterance: onInterviewerAudio,
        onSpeechStart: () => clearTimeout(answerTimer),
        onLevel: (v) => ($('#meterSys').style.width = v * 100 + '%')
      });
      sysListener.start();
    }
    if (settings.captureMic) {
      const m = await getMicStream();
      micListener = new Listener(m, {
        name: 'you', silenceMs: 1200, onUtterance: onMicAudio,
        onLevel: (v) => ($('#meterMic').style.width = v * 100 + '%')
      });
      micListener.start();
    }
    if (!sysListener && !micListener) { banner('Settings mein kam se kam ek audio source on karo.', true); return; }
    listening = true;
    $('#btnListen').textContent = '■ Stop listening';
    $('#btnListen').classList.add('stop');
    setStatus('listening', 'Listening');
  } catch (e) {
    stopListening();
    banner('Audio start nahi hua: ' + e.message, true);
    setStatus('error', 'Error');
  }
}
function stopListening() {
  sysListener?.stop(); micListener?.stop();
  sysListener = micListener = null;
  listening = false;
  $('#btnListen').textContent = '● Start listening';
  $('#btnListen').classList.remove('stop');
  setStatus('', 'Idle');
  if (pendingQ) fireAnswer();
}
const toggleListen = () => (listening ? stopListening() : startListening());

// ---------------- Screenshot solve ----------------
async function solveScreen() {
  if (!settings.hasApiKey) { banner('Pehle Settings mein OpenAI API key daalo.', true); return; }
  showView('live');
  const requestId = uid();
  setStatus('thinking', 'Reading screen…');
  const res = await window.api.screenshot(requestId);
  if (res.error) { banner(res.error, true); setStatus('error', 'Error'); return; }
  const card = makeCard($('#feed'), { q: 'Screen question', tag: '📷', img: res.preview });
  setStatus('thinking', 'Solving…');
  const aEl = card.querySelector('.a');
  aEl.classList.add('thinking');
  const item = { id: uid(), kind: 'shot', q: 'Screen question', a: '', ts: Date.now() };
  session.items.push(item);
  streams.set(requestId, {
    el: aEl, item, text: '',
    onDone: (text) => { item.a = text; aEl.classList.remove('thinking'); persist(); }
  });
}

// ---------------- Demo mode ----------------
let demoQs = [];
let demoIdx = 0;
const FALLBACK_QS = [
  'Tell me about yourself.',
  'What is the difference between let, const and var in JavaScript?',
  'Explain how a REST API works.',
  'Tell me about a project you are proud of and your role in it.',
  'Describe a time you faced a difficult deadline. How did you handle it?'
];
function renderDemoList() {
  $('#demoList').innerHTML = '';
  demoQs.forEach((q, i) => {
    const li = document.createElement('li');
    li.textContent = q;
    if (i < demoIdx) li.className = 'done';
    $('#demoList').appendChild(li);
  });
  $('#btnDemoNext').disabled = demoIdx >= demoQs.length;
  $('#btnDemoAll').disabled = demoIdx >= demoQs.length;
}
async function loadDemo() {
  $('#btnDemoLoad').disabled = true;
  $('#btnDemoLoad').textContent = 'Generating…';
  const res = settings.hasApiKey ? await window.api.demoQuestions() : { error: 'no key' };
  demoQs = res.questions && res.questions.length ? res.questions : FALLBACK_QS;
  if (res.error && settings.hasApiKey) banner('Custom questions nahi bane, default list use ho rahi hai.', false);
  demoIdx = 0;
  renderDemoList();
  $('#btnDemoLoad').disabled = false;
  $('#btnDemoLoad').textContent = 'Regenerate questions';
}
function speak(text) {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    const v = speechSynthesis.getVoices().find((v) => /en-IN/i.test(v.lang)) ||
              speechSynthesis.getVoices().find((v) => /^en/i.test(v.lang));
    if (v) u.voice = v;
    u.rate = 1.0;
    u.onend = resolve; u.onerror = resolve;
    speechSynthesis.speak(u);
  });
}
async function demoNext() {
  if (demoIdx >= demoQs.length) return;
  const q = demoQs[demoIdx];
  const li = $('#demoList').children[demoIdx];
  li && (li.className = 'current');
  showView('live');
  const card = makeCard($('#feed'), { q, partial: true, tag: 'Q' });
  setStatus('thinking', 'Interviewer speaking…');
  // Pause live capture while our own voice speaks, so the question isn't picked up twice.
  const wasListening = listening;
  if (wasListening) stopListening();
  await speak(q);
  ask(q, { card });
  if (wasListening) startListening();
  demoIdx++;
  renderDemoList();
}
async function demoAll() {
  while (demoIdx < demoQs.length) {
    await demoNext();
    await waitForIdle();
    await new Promise((r) => setTimeout(r, 2500));
  }
}
function waitForIdle() {
  return new Promise((resolve) => {
    const t = setInterval(() => { if (!streams.size) { clearInterval(t); resolve(); } }, 200);
  });
}

// ---------------- History ----------------
let openSession = null;
async function loadHistory() {
  $('#historyDetail').hidden = true;
  const list = $('#historyList');
  list.hidden = false;
  const sessions = await window.api.listSessions();
  list.innerHTML = sessions.length ? '' : '<div class="empty">Abhi koi session save nahi hua.</div>';
  sessions.forEach((s) => {
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = '<div class="t"></div><div class="m"></div>';
    el.querySelector('.t').textContent = s.title || 'Session';
    el.querySelector('.m').textContent = `${new Date(s.startedAt).toLocaleString()} · ${s.count} items`;
    el.onclick = () => openHistory(s.id);
    list.appendChild(el);
  });
}
async function openHistory(id) {
  openSession = await window.api.getSession(id);
  if (!openSession) return;
  $('#historyList').hidden = true;
  $('#historyDetail').hidden = false;
  const feed = $('#historyFeed');
  feed.innerHTML = '';
  openSession.items.forEach((i) => {
    makeCard(feed, { q: i.q, a: i.a, you: i.you, tag: i.kind === 'shot' ? '📷' : 'Q' });
  });
  feed.scrollTop = 0;
}
function sessionTranscript(s) {
  return s.items.map((i, n) =>
    `Q${n + 1} (interviewer): ${i.q}\nSuggested answer: ${i.a}${i.you ? `\nWhat candidate actually said: ${i.you}` : ''}`
  ).join('\n\n');
}
function getFeedback() {
  if (!openSession) return;
  const feed = $('#historyFeed');
  const card = makeCard(feed, { q: 'Interview feedback', tag: '★' });
  const aEl = card.querySelector('.a');
  aEl.classList.add('thinking');
  const requestId = uid();
  streams.set(requestId, { el: aEl, text: '', onDone: () => aEl.classList.remove('thinking') });
  window.api.feedback(requestId, sessionTranscript(openSession));
}

// ---------------- Settings ----------------
function applyWindowPrefs() {
  document.documentElement.style.setProperty('--bg-alpha', settings.opacity);
}
function fillSettings() {
  const f = $('#settingsForm');
  for (const el of f.elements) {
    if (!el.name || el.name === 'apiKey') continue;
    if (el.type === 'checkbox') el.checked = !!settings[el.name];
    else if (settings[el.name] !== undefined) el.value = settings[el.name];
  }
  $('#keyState').textContent = settings.hasApiKey ? '✓ saved' : '(not set)';
  $('#opacityVal').textContent = Math.round(settings.opacity * 100) + '%';
  $('#silenceVal').textContent = settings.silenceMs;
}
async function saveSettingsForm(e) {
  e && e.preventDefault();
  const f = $('#settingsForm');
  const patch = {};
  for (const el of f.elements) {
    if (!el.name) continue;
    if (el.name === 'apiKey') { if (el.value.trim()) patch.apiKey = el.value.trim(); continue; }
    if (el.type === 'checkbox') patch[el.name] = el.checked;
    else if (el.type === 'range') patch[el.name] = Number(el.value);
    else patch[el.name] = el.value;
  }
  settings = await window.api.setSettings(patch);
  f.elements.apiKey.value = '';
  fillSettings();
  applyWindowPrefs();
  if (sysListener) sysListener.silenceMs = settings.silenceMs;
  $('#savedMsg').textContent = 'Saved ✓';
  setTimeout(() => ($('#savedMsg').textContent = ''), 2000);
}

// ---------------- Wire up ----------------
async function init() {
  settings = await window.api.getSettings();
  fillSettings();
  applyWindowPrefs();
  if (!settings.hasApiKey) {
    showView('settings');
    banner('Shuru karne ke liye apni OpenAI API key daalo aur Save dabao.');
  }

  $$('.tab').forEach((t) => (t.onclick = () => showView(t.dataset.view)));
  $('#btnMin').onclick = () => window.api.minimize();
  $('#btnClose').onclick = async () => { await persist(); window.api.close(); };
  $('#btnListen').onclick = toggleListen;
  $('#btnShot').onclick = solveScreen;
  $('#btnNew').onclick = async () => {
    await persist();
    session = newSession();
    $('#feed').innerHTML = '<div class="empty" id="empty"><p>Naya session shuru. <b>Start listening</b> dabao.</p></div>';
  };
  $('#askForm').onsubmit = (e) => {
    e.preventDefault();
    const v = $('#askInput').value; $('#askInput').value = '';
    ask(v);
  };

  $('#btnDemoLoad').onclick = loadDemo;
  $('#btnDemoNext').onclick = demoNext;
  $('#btnDemoAll').onclick = demoAll;

  $('#btnBack').onclick = loadHistory;
  $('#btnFeedback').onclick = getFeedback;
  $('#btnDelete').onclick = async () => {
    if (!openSession) return;
    await window.api.deleteSession(openSession.id);
    openSession = null; loadHistory();
  };

  $('#settingsForm').onsubmit = saveSettingsForm;
  $('#settingsForm').elements.opacity.oninput = (e) => {
    document.documentElement.style.setProperty('--bg-alpha', e.target.value);
    $('#opacityVal').textContent = Math.round(e.target.value * 100) + '%';
  };
  $('#settingsForm').elements.silenceMs.oninput = (e) => ($('#silenceVal').textContent = e.target.value);
  $('#btnResumeFile').onclick = () => $('#resumeFile').click();
  $('#resumeFile').onchange = async (e) => {
    const file = e.target.files[0];
    if (file) $('#settingsForm').elements.resume.value = await file.text();
  };
  $('#clickThrough').onchange = (e) => window.api.setClickThrough(e.target.checked);

  $('#btnStop').onclick = stopAll;
  window.api.onStopAll(stopAll);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && streams.size) stopAll(); });
  window.api.onAnswerNow(() => { if (pendingQ) fireAnswer(); else $('#askInput').focus(); });
  window.api.onScreenshot(solveScreen);
  window.api.onToggleListen(toggleListen);
  window.api.onClickThrough((on) => {
    $('#clickThrough').checked = on;
    banner(on ? 'Click-through ON. Wapas normal ke liye ⌘⇧M dabao.' : 'Click-through OFF.');
  });

  speechSynthesis.getVoices(); // warm up voice list
}
init();
