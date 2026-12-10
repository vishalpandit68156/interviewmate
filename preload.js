const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const fn = (_e, data) => cb(data);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),

  transcribe: (audio, mime) => ipcRenderer.invoke('ai:transcribe', { audio, mime }),
  answer: (requestId, question, history) => ipcRenderer.invoke('ai:answer', { requestId, question, history }),
  cancel: (requestId) => ipcRenderer.invoke('ai:cancel', requestId),
  screenshot: (requestId) => ipcRenderer.invoke('ai:screenshot', { requestId }),
  feedback: (requestId, transcript) => ipcRenderer.invoke('ai:feedback', { requestId, transcript }),
  demoQuestions: () => ipcRenderer.invoke('ai:demoQuestions'),
  mcqGenerate: (topic, count, difficulty) => ipcRenderer.invoke('mcq:generate', { topic, count, difficulty }),
  mcqSolve: (q, options) => ipcRenderer.invoke('mcq:solve', { q, options }),
  quickText: (text) => ipcRenderer.invoke('mcq:quickText', { text }),
  quickScreen: () => ipcRenderer.invoke('mcq:quickScreen'),
  onQuickScreen: on('ui:quickScreen'),
  onQuickClipboard: on('ui:quickClipboard'),
  onStopAll: on('ui:stopAll'),

  saveSession: (s) => ipcRenderer.invoke('sessions:save', s),
  listSessions: () => ipcRenderer.invoke('sessions:list'),
  getSession: (id) => ipcRenderer.invoke('sessions:get', id),
  deleteSession: (id) => ipcRenderer.invoke('sessions:delete', id),

  minimize: () => ipcRenderer.invoke('win:minimize'),
  close: () => ipcRenderer.invoke('win:close'),
  setClickThrough: (on) => ipcRenderer.invoke('win:clickThrough', on),

  onDelta: on('ai:delta'),
  onDone: on('ai:done'),
  onError: on('ai:error'),
  onAnswerNow: on('ui:answerNow'),
  onScreenshot: on('ui:screenshot'),
  onToggleListen: on('ui:toggleListen'),
  onClickThrough: on('ui:clickThrough')
});
