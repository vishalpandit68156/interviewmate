// MCQ mode: practice quiz with optional AI Auto-Solve (works on this built-in quiz only).
(function () {
  const KEYS = ['A', 'B', 'C', 'D'];
  let quiz = null;      // { questions, idx, results[], startedAt, endedAt }
  let auto = false;
  let busy = false;
  let timerInt = null;

  const el = (id) => document.getElementById(id);
  let show = (which) => {
    el('mcqSetup').hidden = which !== 'setup';
    el('mcqQuiz').hidden = which !== 'quiz';
    el('mcqResult').hidden = which !== 'result';
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- setup ----------
  el('mcqTopic').onchange = () => { el('mcqCustom').hidden = el('mcqTopic').value !== 'custom'; };
  el('mcqStart').onclick = () => start(false);
  el('mcqStartAuto').onclick = () => start(true);

  async function getQuestions() {
    const sel = el('mcqTopic').value;
    const topic = sel === 'custom' ? (el('mcqCustom').value.trim() || 'General computer science') : sel;
    const count = Number(el('mcqCount').value);
    const diff = el('mcqDiff').value;
    const fromBank = () => {
      const pool = MCQ_BANK.filter((q) => topic === 'Mixed' || q.t === topic);
      return shuffle(pool.length ? pool : MCQ_BANK).slice(0, count);
    };
    if (el('mcqSource').value === 'bank' || !settings.hasApiKey) {
      if (el('mcqSource').value === 'ai' && !settings.hasApiKey) banner('API key nahi hai, built-in bank use ho raha hai.');
      return fromBank();
    }
    const res = await window.api.mcqGenerate(topic === 'Mixed' ? 'Mixed: aptitude, DSA, DBMS, OS, OOP, networks' : topic, count, diff);
    if (res.error) { banner('AI questions nahi bane, built-in bank use ho raha hai. (' + res.error + ')', true); return fromBank(); }
    return res.questions;
  }

  async function start(withAuto) {
    const btns = [el('mcqStart'), el('mcqStartAuto')];
    btns.forEach((b) => (b.disabled = true));
    el('mcqStart').textContent = 'Loading…';
    const questions = await getQuestions();
    btns.forEach((b) => (b.disabled = false));
    el('mcqStart').textContent = 'Start quiz';
    begin(questions, withAuto);
  }

  function begin(questions, withAuto) {
    quiz = { questions, idx: 0, results: questions.map(() => null), startedAt: Date.now(), endedAt: null };
    show('quiz');
    clearInterval(timerInt);
    timerInt = setInterval(tickTimer, 500);
    tickTimer();
    render();
    if (withAuto) setAuto(true);
  }

  function tickTimer() {
    if (!quiz) return;
    const s = Math.floor(((quiz.endedAt || Date.now()) - quiz.startedAt) / 1000);
    el('mcqTimer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  // ---------- quiz ----------
  function render() {
    const q = quiz.questions[quiz.idx];
    const r = quiz.results[quiz.idx];
    const n = quiz.questions.length;
    el('mcqProgress').textContent = `Q ${quiz.idx + 1}/${n}`;
    el('mcqBar').style.width = `${(quiz.idx / n) * 100}%`;
    el('mcqLiveScore').textContent = `✓ ${quiz.results.filter((x) => x && x.correct).length}`;
    el('mcqQ').textContent = q.q;
    const opts = el('mcqOpts');
    opts.innerHTML = '';
    q.options.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.innerHTML = `<span class="k">${KEYS[i]}</span><span></span>`;
      b.lastChild.textContent = o;
      b.onclick = () => { if (!auto && !quiz.results[quiz.idx]) pick(i, false, ''); };
      opts.appendChild(b);
    });
    el('mcqExplain').hidden = true;
    if (r) reveal(r);
    el('mcqNext').textContent = quiz.idx === n - 1 ? 'Finish ✓' : 'Next →';
    el('mcqAiOne').disabled = !!r || auto;
  }

  function pick(i, byAI, reason) {
    const q = quiz.questions[quiz.idx];
    const r = { picked: i, byAI, reason, correct: i === q.answer };
    quiz.results[quiz.idx] = r;
    reveal(r);
    el('mcqLiveScore').textContent = `✓ ${quiz.results.filter((x) => x && x.correct).length}`;
    el('mcqAiOne').disabled = true;
  }

  function reveal(r) {
    const q = quiz.questions[quiz.idx];
    [...el('mcqOpts').children].forEach((b, i) => {
      b.disabled = true;
      if (i === q.answer) b.classList.add('correct');
      if (i === r.picked && !r.correct) b.classList.add('wrong');
      if (r.byAI && i === r.picked) b.classList.add('ai');
    });
    const ex = el('mcqExplain');
    ex.hidden = false;
    ex.innerHTML = '';
    const head = document.createElement('div');
    head.innerHTML = `<b>${r.correct ? '✓ Correct' : '✗ Wrong'}${r.byAI ? ' (AI)' : ''}</b>`;
    ex.appendChild(head);
    if (r.byAI && r.reason) { const d = document.createElement('div'); d.textContent = 'AI: ' + r.reason; ex.appendChild(d); }
    if (q.explanation) { const d = document.createElement('div'); d.className = 'muted'; d.textContent = q.explanation; ex.appendChild(d); }
  }

  async function aiAnswerCurrent() {
    if (quiz.results[quiz.idx] || busy) return;
    if (!settings.hasApiKey) { banner('AI answer ke liye Settings mein API key daalo.', true); setAuto(false); return false; }
    busy = true;
    const q = quiz.questions[quiz.idx];
    const btns = [...el('mcqOpts').children];
    el('mcqExplain').hidden = false;
    el('mcqExplain').innerHTML = '<span class="muted">🤖 AI padh raha hai…</span>';
    const res = await window.api.mcqSolve(q.q, q.options);
    busy = false;
    if (res.error || !(res.index >= 0 && res.index <= 3)) {
      banner('AI answer nahi de paya: ' + (res.error || 'invalid reply'), true);
      el('mcqExplain').hidden = true;
      return false;
    }
    btns[res.index]?.classList.add('ai');
    await sleep(auto ? 500 : 0);
    pick(res.index, true, res.reason);
    return true;
  }

  function next() {
    if (quiz.idx < quiz.questions.length - 1) { quiz.idx++; render(); }
    else finish();
  }

  async function runAuto() {
    while (auto && quiz && !quiz.endedAt) {
      if (!quiz.results[quiz.idx]) {
        const ok = await aiAnswerCurrent();
        if (!ok) { setAuto(false); break; }
      }
      await sleep(1600);
      if (!auto) break;
      next();
      await sleep(300);
    }
  }

  function setAuto(on) {
    auto = on;
    el('mcqAuto').classList.toggle('on', on);
    el('mcqAuto').textContent = on ? '■ Stop Auto' : '🤖 Auto-Solve';
    el('mcqAiOne').disabled = on || !!(quiz && quiz.results[quiz.idx]);
    if (on) runAuto();
  }

  el('mcqAuto').onclick = () => setAuto(!auto);
  el('mcqAiOne').onclick = aiAnswerCurrent;
  el('mcqNext').onclick = () => { if (!auto) next(); };
  el('mcqEnd').onclick = () => { setAuto(false); finish(); };

  // ---------- result ----------
  function finish() {
    if (!quiz) return;
    setAuto(false);
    quiz.endedAt = Date.now();
    clearInterval(timerInt);
    const n = quiz.questions.length;
    const answered = quiz.results.filter(Boolean);
    const correct = answered.filter((r) => r.correct).length;
    const ai = answered.filter((r) => r.byAI);
    const aiCorrect = ai.filter((r) => r.correct).length;
    const secs = Math.round((quiz.endedAt - quiz.startedAt) / 1000);
    el('mcqResTitle').textContent = `Result: ${correct}/${n}`;
    el('mcqStats').innerHTML = `
      <div class="stat"><b>${Math.round((correct / n) * 100)}%</b><span>Score</span></div>
      <div class="stat"><b>${Math.floor(secs / 60)}m ${secs % 60}s</b><span>Time</span></div>
      <div class="stat"><b>${ai.length ? Math.round((aiCorrect / ai.length) * 100) + '%' : '–'}</b><span>AI accuracy</span></div>`;
    const rv = el('mcqReview');
    rv.innerHTML = '';
    quiz.questions.forEach((q, i) => {
      const r = quiz.results[i];
      const d = document.createElement('div');
      d.className = 'rv' + (r && r.correct ? '' : ' bad');
      const t = document.createElement('div');
      t.textContent = `${i + 1}. ${q.q}`;
      const a = document.createElement('span');
      a.className = 'muted';
      a.textContent = `Correct: ${KEYS[q.answer]}) ${q.options[q.answer]}` +
        (r ? (r.correct ? '' : ` · Picked: ${KEYS[r.picked]}`) + (r.byAI ? ' · by AI' : '') : ' · skipped');
      d.append(t, a);
      rv.appendChild(d);
    });
    show('result');
    saveToHistory(correct, n, secs);
  }

  async function saveToHistory(correct, n, secs) {
    const items = quiz.questions.map((q, i) => {
      const r = quiz.results[i];
      return {
        id: 'q' + i, kind: 'mcq', q: q.q,
        a: `Correct: ${KEYS[q.answer]}) ${q.options[q.answer]}. ${q.explanation || ''}`,
        you: r ? `${KEYS[r.picked]}) ${q.options[r.picked]}${r.byAI ? ' (AI)' : ''} ${r.correct ? '✓' : '✗'}` : 'skipped',
        ts: quiz.startedAt
      };
    });
    await window.api.saveSession({
      id: 'mcq-' + quiz.startedAt.toString(36),
      title: `MCQ · ${el('mcqTopic').value === 'custom' ? el('mcqCustom').value : el('mcqTopic').value} · ${correct}/${n} in ${Math.floor(secs / 60)}m${secs % 60}s`,
      startedAt: quiz.startedAt,
      items
    });
  }

  el('mcqRetry').onclick = () => begin(quiz.questions, false);
  el('mcqNew').onclick = () => { quiz = null; show('setup'); };

  // ---------- Quick Answer ----------
  function qaShow(res, label) {
    const out = el('qaOut');
    out.hidden = false;
    out.className = 'qa-out';
    if (res.error) {
      out.classList.add('err');
      el('qaLetter').textContent = '!';
      el('qaAns').textContent = 'Error';
      el('qaWhy').textContent = res.error;
      return;
    }
    if (!res.letter) {
      out.classList.add('low');
      el('qaLetter').textContent = '?';
      el('qaAns').textContent = 'No MCQ found';
      el('qaWhy').textContent = res.reason || '';
      return;
    }
    if (res.confidence === 'low') out.classList.add('low');
    el('qaLetter').textContent = String(res.letter).toUpperCase().slice(0, 1);
    el('qaAns').textContent = res.answer || '';
    el('qaWhy').textContent = `${res.reason || ''} · ${label} · ${(res.ms / 1000).toFixed(1)}s · ${res.confidence || ''}`;
  }
  function qaLoading(text) {
    el('mcqQuickCard').hidden = false;
    const out = el('qaOut');
    out.hidden = false; out.className = 'qa-out';
    el('qaLetter').textContent = '…';
    el('qaAns').textContent = text;
    el('qaWhy').textContent = '';
  }
  function needKey() {
    if (settings.hasApiKey) return false;
    banner('Quick Answer ke liye Settings mein API key daalo.', true);
    return true;
  }
  async function qaFromText(text) {
    text = (text || '').trim();
    if (!text) { banner('Pehle question + options paste karo.', true); return; }
    if (needKey()) return;
    showView('mcq');
    el('qaText').value = text;
    qaLoading('Reading question…');
    qaShow(await window.api.quickText(text), 'text');
  }
  async function qaFromScreen() {
    if (needKey()) return;
    showView('mcq');
    qaLoading('Reading screen…');
    qaShow(await window.api.quickScreen(), 'screen');
  }
  el('qaAsk').onclick = () => qaFromText(el('qaText').value);
  el('qaScreen').onclick = qaFromScreen;
  el('qaClear').onclick = () => { el('qaText').value = ''; el('qaOut').hidden = true; };
  el('qaText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) qaFromText(el('qaText').value); });
  window.api.onQuickScreen(qaFromScreen);
  window.api.onQuickClipboard((text) => qaFromText(text));

  // Keep the quick card out of the way while a quiz is running
  const _show = show;
  show = (which) => { _show(which); el('mcqQuickCard').hidden = which !== 'setup'; };

  // Keyboard: A-D / 1-4 to answer, Enter for next (only when MCQ tab visible)
  document.addEventListener('keydown', (e) => {
    if (el('view-mcq').hidden || el('mcqQuiz').hidden || auto) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    const k = e.key.toUpperCase();
    const i = KEYS.indexOf(k) >= 0 ? KEYS.indexOf(k) : ['1', '2', '3', '4'].indexOf(k);
    if (i >= 0 && !quiz.results[quiz.idx]) pick(i, false, '');
    else if (e.key === 'Enter') next();
  });
})();
