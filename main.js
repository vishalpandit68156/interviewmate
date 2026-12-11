// InterviewMate - main process
// Window management, settings storage, OpenAI calls (API key never reaches the renderer).

const {
  app, BrowserWindow, ipcMain, globalShortcut, session,
  desktopCapturer, safeStorage, screen, clipboard
} = require('electron');
const path = require('path');
const fs = require('fs');

const OPENAI = 'https://api.openai.com/v1';
let win;
let clickThrough = false;
const activeStreams = new Map(); // requestId -> AbortController

// ---------------- Settings ----------------
const userDir = () => app.getPath('userData');
const settingsFile = () => path.join(userDir(), 'settings.json');
const sessionsDir = () => path.join(userDir(), 'sessions');

const DEFAULTS = {
  apiKeyEnc: '',
  transcribeModel: 'gpt-4o-mini-transcribe',
  answerModel: 'gpt-4.1-mini',
  smartModel: 'gpt-4.1',            // used for screenshot/coding + feedback
  language: 'auto',                 // auto | en | hi
  answerStyle: 'short',             // short | medium
  answerLanguage: 'english',        // english | hinglish
  resume: '',
  jobDescription: '',
  extraInstructions: '',
  captureSystem: true,
  captureMic: false,
  autoAnswer: true,
  silenceMs: 700,
  opacity: 0.92,
  privacyMode: false                // hides window from screen capture (macOS sharingType none)
};

function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) };
  } catch { return { ...DEFAULTS }; }
}
function saveSettings(s) {
  fs.mkdirSync(userDir(), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2));
}
function getApiKey() {
  const s = loadSettings();
  if (!s.apiKeyEnc) return '';
  try {
    const buf = Buffer.from(s.apiKeyEnc, 'base64');
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
  } catch { return ''; }
}
function publicSettings() {
  const s = loadSettings();
  const { apiKeyEnc, ...rest } = s;
  return { ...rest, hasApiKey: !!apiKeyEnc };
}

// ---------------- Window ----------------
function createWindow() {
  const { width } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: 460,
    height: 640,
    x: width - 480,
    y: 40,
    minWidth: 340,
    minHeight: 260,
    frame: false,
    transparent: true,
    resizable: true,
    hasShadow: true,
    alwaysOnTop: true,
    fullscreenable: false,
    title: 'InterviewMate',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.setContentProtection(!!loadSettings().privacyMode);

  // System audio (loopback) for getDisplayMedia from the renderer.
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
      callback({ video: sources[0], audio: 'loopback' });
    }).catch(() => callback(null));
  }, { useSystemPicker: false });

  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(['media', 'display-capture', 'clipboard-sanitized-write'].includes(permission));
  });
}

function setClickThrough(on) {
  clickThrough = on;
  win.setIgnoreMouseEvents(on, { forward: true });
  win.webContents.send('ui:clickThrough', on);
}

function registerShortcuts() {
  const S = (acc, fn) => { try { globalShortcut.register(acc, fn); } catch {} };
  S('CommandOrControl+Shift+H', () => {
    if (win.isVisible()) win.hide(); else { win.showInactive(); }
  });
  S('CommandOrControl+Shift+M', () => setClickThrough(!clickThrough));
  S('CommandOrControl+Shift+Return', () => win.webContents.send('ui:answerNow'));
  S('CommandOrControl+Shift+S', () => win.webContents.send('ui:screenshot'));
  S('CommandOrControl+Shift+L', () => win.webContents.send('ui:toggleListen'));
  S('CommandOrControl+Shift+X', () => {
    for (const c of activeStreams.values()) c.abort();
    win.webContents.send('ui:stopAll');
  });
  S('CommandOrControl+Shift+A', () => win.webContents.send('ui:quickScreen'));
  S('CommandOrControl+Shift+V', () => win.webContents.send('ui:quickClipboard', clipboard.readText()));
  const move = (dx, dy) => { const [x, y] = win.getPosition(); win.setPosition(x + dx, y + dy); };
  S('CommandOrControl+Shift+Up', () => move(0, -40));
  S('CommandOrControl+Shift+Down', () => move(0, 40));
  S('CommandOrControl+Shift+Left', () => move(-40, 0));
  S('CommandOrControl+Shift+Right', () => move(40, 0));
}

// ---------------- OpenAI helpers ----------------
function requireKey() {
  const key = getApiKey();
  if (!key) throw new Error('OpenAI API key missing. Settings mein key daalo.');
  return key;
}

async function transcribe(audioBuffer, mime) {
  const key = requireKey();
  const s = loadSettings();
  const ext = mime.includes('mp4') ? 'mp4' : mime.includes('ogg') ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: mime }), `chunk.${ext}`);
  form.append('model', s.transcribeModel);
  if (s.language && s.language !== 'auto') form.append('language', s.language);
  form.append('prompt', 'Job interview conversation. May contain English, Hindi or Hinglish and technical terms.');
  const res = await fetch(`${OPENAI}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form
  });
  if (!res.ok) throw new Error(`Transcription failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  return (json.text || '').trim();
}

function systemPrompt(s) {
  const len = s.answerStyle === 'medium'
    ? '3 to 5 short sentences'
    : '1 to 3 short sentences';
  const lang = s.answerLanguage === 'hinglish'
    ? 'Reply in natural Hinglish (Hindi words in Roman script mixed with English), the way an Indian candidate actually speaks.'
    : 'Reply in very simple spoken English. Use easy, everyday words and short sentences. No big or fancy words. It should sound like a normal person talking, not like a textbook.';
  return [
    'You are helping a job candidate during an interview. You write the exact words the candidate will say out loud, so they can just read it.',
    `Speak in first person as the candidate ("I", "my"). ${lang}`,
    `Keep it SHORT and quick: ${len}. Give the direct answer in the very first sentence, then at most one short example from the candidate's resume if it fits.`,
    'Sound human and relaxed, like a real person speaking: no bullet points, no headings, no markdown, no "Great question", no filler, no repeating the question, no going around in circles.',
    'If it is a technical question, answer correctly but in the simplest words, like explaining to a friend. Only give a tiny code snippet if code is truly needed.',
    'Never invent companies, degrees or numbers that are not in the resume. If the resume lacks it, answer generally and honestly.',
    'If the transcript is not a question (small talk, greeting), give a short natural reply the candidate can say.',
    s.resume ? `\nCANDIDATE RESUME:\n${s.resume}` : '',
    s.jobDescription ? `\nJOB DESCRIPTION:\n${s.jobDescription}` : '',
    s.extraInstructions ? `\nEXTRA INSTRUCTIONS FROM CANDIDATE:\n${s.extraInstructions}` : ''
  ].join('\n');
}

// Streams chat completion deltas to the renderer.
async function streamChat({ requestId, model, messages, maxTokens = 500 }) {
  const key = requireKey();
  const controller = new AbortController();
  activeStreams.set(requestId, controller);
  let full = '';
  let timedOut = '';
  // No first word within 45s, or longer than 2 min in total -> stop with a clear error.
  const firstTimer = setTimeout(() => { timedOut = 'No reply from OpenAI in 45 seconds. Internet ya API key check karo, phir dobara try karo.'; controller.abort(); }, 45000);
  const totalTimer = setTimeout(() => { timedOut = 'Answer took more than 2 minutes, stopped.'; controller.abort(); }, 120000);
  try {
    const res = await fetch(`${OPENAI}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: true, max_tokens: maxTokens, temperature: 0.5 }),
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`Answer failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const data = t.slice(5).trim();
        if (data === '[DONE]') continue;
        let parsed;
        try { parsed = JSON.parse(data); } catch { continue; }
        if (parsed.error) throw new Error(parsed.error.message || 'OpenAI error');
        {
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            if (!full) clearTimeout(firstTimer);
            full += delta;
            win?.webContents.send('ai:delta', { requestId, delta });
          }
        }
      }
    }
    win?.webContents.send('ai:done', { requestId, text: full });
  } catch (e) {
    if (timedOut) win?.webContents.send('ai:error', { requestId, error: timedOut });
    else if (e.name === 'AbortError') win?.webContents.send('ai:done', { requestId, text: full, aborted: true });
    else win?.webContents.send('ai:error', { requestId, error: e.message });
  } finally {
    clearTimeout(firstTimer); clearTimeout(totalTimer);
    activeStreams.delete(requestId);
  }
}

// ---------------- IPC ----------------
ipcMain.handle('settings:get', () => publicSettings());

ipcMain.handle('settings:set', (_e, patch) => {
  const s = loadSettings();
  const next = { ...s, ...patch };
  delete next.hasApiKey;
  if (typeof patch.apiKey === 'string') {
    const k = patch.apiKey.trim();
    next.apiKeyEnc = k
      ? (safeStorage.isEncryptionAvailable()
          ? safeStorage.encryptString(k).toString('base64')
          : Buffer.from(k, 'utf8').toString('base64'))
      : '';
    delete next.apiKey;
  }
  saveSettings(next);
  if ('privacyMode' in patch) win.setContentProtection(!!patch.privacyMode);
  return publicSettings();
});

ipcMain.handle('ai:transcribe', async (_e, { audio, mime }) => {
  try { return { text: await transcribe(Buffer.from(audio), mime) }; }
  catch (e) { return { error: e.message }; }
});

ipcMain.handle('ai:answer', (_e, { requestId, question, history }) => {
  const s = loadSettings();
  const messages = [{ role: 'system', content: systemPrompt(s) }];
  for (const h of (history || []).slice(-6)) {
    messages.push({ role: 'user', content: `Interviewer: ${h.q}` });
    if (h.a) messages.push({ role: 'assistant', content: h.a });
  }
  messages.push({ role: 'user', content: `Interviewer: ${question}` });
  streamChat({ requestId, model: s.answerModel, messages, maxTokens: s.answerStyle === 'medium' ? 350 : 160 });
  return { ok: true };
});

ipcMain.handle('ai:cancel', (_e, requestId) => {
  activeStreams.get(requestId)?.abort();
  return true;
});

ipcMain.handle('ai:screenshot', async (_e, { requestId }) => {
  const s = loadSettings();
  const wasVisible = win.isVisible();
  try {
    requireKey();
    if (wasVisible) win.hide();
    await new Promise(r => setTimeout(r, 250));
    const display = screen.getPrimaryDisplay();
    const { width, height } = display.size;
    const scale = Math.min(1, 1600 / width);
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.round(width * scale), height: Math.round(height * scale) }
    });
    if (wasVisible) win.showInactive();
    const img = sources[0].thumbnail.toDataURL();
    const messages = [
      { role: 'system', content: systemPrompt(s) + '\n\nThe candidate shared a screenshot of a question (coding, aptitude or MCQ). Identify the question, then give: 1) a one-line approach the candidate can say out loud, 2) the solution (clean code with brief comments if coding; the correct option with one-line reason if MCQ), 3) time/space complexity for coding. Markdown code blocks are allowed here.' },
      { role: 'user', content: [
        { type: 'text', text: 'Solve the question visible on this screen.' },
        { type: 'image_url', image_url: { url: img, detail: 'high' } }
      ] }
    ];
    streamChat({ requestId, model: s.smartModel, messages, maxTokens: 1200 });
    return { ok: true, preview: sources[0].thumbnail.resize({ width: 240 }).toDataURL() };
  } catch (e) {
    if (wasVisible && !win.isVisible()) win.showInactive();
    return { error: e.message };
  }
});

ipcMain.handle('ai:feedback', (_e, { requestId, transcript }) => {
  const s = loadSettings();
  const messages = [
    { role: 'system', content: 'You are an experienced interview coach for Indian tech candidates. Given an interview transcript (interviewer questions, suggested answers, and what the candidate said if available), give concise feedback in simple English: overall impression (2 lines), 3 strengths, 3 things to improve with a better sample line for each, and the 3 topics to revise. Use short markdown headings and bullets.' + (s.jobDescription ? `\nJob description:\n${s.jobDescription}` : '') },
    { role: 'user', content: transcript }
  ];
  streamChat({ requestId, model: s.smartModel, messages, maxTokens: 900 });
  return { ok: true };
});

// ---------------- MCQ mode ----------------
async function jsonChat(model, system, user, temperature = 0.2) {
  const key = requireKey();
  const res = await fetch(`${OPENAI}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model, temperature,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }]
    }),
    signal: AbortSignal.timeout(45000)
  });
  if (!res.ok) throw new Error(`(${res.status}) ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  return JSON.parse(json.choices[0].message.content);
}

ipcMain.handle('mcq:generate', async (_e, { topic, count, difficulty }) => {
  const s = loadSettings();
  try {
    const out = await jsonChat(
      s.answerModel,
      'You write multiple-choice questions for Indian campus placement and college viva practice. Return JSON {"questions":[{"q":string,"options":[4 strings],"answer":index 0-3,"explanation":string under 30 words}]}. Exactly one correct option. Vary which index is correct. No "all of the above".',
      `Topic: ${topic}\nDifficulty: ${difficulty}\nNumber of questions: ${count}`,
      0.8
    );
    const qs = (out.questions || []).filter(q => q.q && Array.isArray(q.options) && q.options.length === 4 && Number.isInteger(q.answer));
    if (!qs.length) throw new Error('Model returned no valid questions');
    return { questions: qs.slice(0, count) };
  } catch (e) { return { error: e.message }; }
});

ipcMain.handle('mcq:solve', async (_e, { q, options }) => {
  const s = loadSettings();
  try {
    const out = await jsonChat(
      s.answerModel,
      'Answer the multiple-choice question. Return JSON {"index": 0-3, "reason": "one short sentence"}.',
      `${q}\n${options.map((o, i) => `${i}) ${o}`).join('\n')}`
    );
    return { index: Number(out.index), reason: out.reason || '' };
  } catch (e) { return { error: e.message }; }
});

// Quick Answer: returns just the option letter + one line, from pasted text or a screen capture.
const QUICK_SYS = 'You answer multiple-choice questions. Find the question and its options (A-D or 1-4). Return JSON {"letter":"A|B|C|D","answer":"text of the correct option","reason":"one short sentence","confidence":"high|medium|low"}. If there is no MCQ, return {"letter":"","answer":"","reason":"No MCQ found","confidence":"low"}.';

ipcMain.handle('mcq:quickText', async (_e, { text }) => {
  const s = loadSettings();
  try {
    const t0 = Date.now();
    const out = await jsonChat(s.answerModel, QUICK_SYS, text.slice(0, 6000));
    return { ...out, ms: Date.now() - t0 };
  } catch (e) { return { error: e.message }; }
});

ipcMain.handle('mcq:quickScreen', async () => {
  const s = loadSettings();
  const wasVisible = win.isVisible();
  try {
    const key = requireKey();
    const t0 = Date.now();
    if (wasVisible) win.hide();
    await new Promise(r => setTimeout(r, 200));
    const { width, height } = screen.getPrimaryDisplay().size;
    const scale = Math.min(1, 1600 / width);
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.round(width * scale), height: Math.round(height * scale) }
    });
    if (wasVisible) win.showInactive();
    const img = sources[0].thumbnail.toDataURL();
    const res = await fetch(`${OPENAI}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: s.smartModel, temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: QUICK_SYS },
          { role: 'user', content: [
            { type: 'text', text: 'Answer the MCQ visible on this screen.' },
            { type: 'image_url', image_url: { url: img, detail: 'high' } }
          ] }
        ]
      }),
      signal: AbortSignal.timeout(60000)
    });
    if (!res.ok) throw new Error(`(${res.status}) ${(await res.text()).slice(0, 200)}`);
    const json = await res.json();
    return { ...JSON.parse(json.choices[0].message.content), ms: Date.now() - t0 };
  } catch (e) {
    if (wasVisible && !win.isVisible()) win.showInactive();
    return { error: e.name === 'TimeoutError' ? 'Screen read timed out (60s). Dobara try karo.' : e.message };
  }
});

ipcMain.handle('ai:demoQuestions', async () => {
  const s = loadSettings();
  try {
    const key = requireKey();
    const res = await fetch(`${OPENAI}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: s.answerModel,
        temperature: 0.8,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'You are an interviewer. Return JSON {"questions": [..]} with exactly 5 realistic spoken interview questions (1 intro, 2 technical, 1 project, 1 behavioural), each under 25 words, tailored to the resume and job description if given.' },
          { role: 'user', content: `Resume:\n${s.resume || '(not given)'}\n\nJob description:\n${s.jobDescription || '(fresher software developer role)'}` }
        ]
      })
    });
    if (!res.ok) throw new Error(`(${res.status}) ${(await res.text()).slice(0, 200)}`);
    const json = await res.json();
    return { questions: JSON.parse(json.choices[0].message.content).questions };
  } catch (e) {
    return { error: e.message };
  }
});

// Sessions (history)
ipcMain.handle('sessions:save', (_e, sessionData) => {
  fs.mkdirSync(sessionsDir(), { recursive: true });
  const file = path.join(sessionsDir(), `${sessionData.id}.json`);
  fs.writeFileSync(file, JSON.stringify(sessionData, null, 2));
  return true;
});
ipcMain.handle('sessions:list', () => {
  try {
    return fs.readdirSync(sessionsDir())
      .filter(f => f.endsWith('.json'))
      .map(f => JSON.parse(fs.readFileSync(path.join(sessionsDir(), f), 'utf8')))
      .sort((a, b) => b.startedAt - a.startedAt)
      .map(({ id, title, startedAt, items }) => ({ id, title, startedAt, count: items.length }));
  } catch { return []; }
});
ipcMain.handle('sessions:get', (_e, id) => {
  try { return JSON.parse(fs.readFileSync(path.join(sessionsDir(), `${path.basename(id)}.json`), 'utf8')); }
  catch { return null; }
});
ipcMain.handle('sessions:delete', (_e, id) => {
  try { fs.unlinkSync(path.join(sessionsDir(), `${path.basename(id)}.json`)); } catch {}
  return true;
});

// Window controls
ipcMain.handle('win:minimize', () => win.minimize());
ipcMain.handle('win:close', () => app.quit());
ipcMain.handle('win:clickThrough', (_e, on) => setClickThrough(!!on));

// ---------------- App lifecycle ----------------
app.whenReady().then(() => {
  createWindow();
  registerShortcuts();
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
