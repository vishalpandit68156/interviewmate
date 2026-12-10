// Audio capture + simple voice-activity detection.
// Each Listener keeps a MediaRecorder running and cuts it into one file per utterance
// (speech followed by `silenceMs` of quiet). Long silences are discarded so you don't
// pay to transcribe dead air.

class Listener {
  constructor(stream, { name, silenceMs = 900, onUtterance, onLevel, onSpeechStart }) {
    this.stream = stream;
    this.name = name;
    this.silenceMs = silenceMs;
    this.onUtterance = onUtterance;
    this.onLevel = onLevel || (() => {});
    this.onSpeechStart = onSpeechStart || (() => {});
    this.mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
      .find((m) => MediaRecorder.isTypeSupported(m)) || '';
    this.speaking = false;
    this.noiseFloor = 0.004;
    this.running = false;
  }

  start() {
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    src.connect(this.analyser);
    this.buf = new Float32Array(this.analyser.fftSize);
    this.running = true;
    this._newRecorder();
    this.timer = setInterval(() => this._tick(), 50);
  }

  stop() {
    this.running = false;
    clearInterval(this.timer);
    try { if (this.rec && this.rec.state !== 'inactive') { this._cut(this.speechStart != null); } } catch {}
    this.stream.getTracks().forEach((t) => t.stop());
    try { this.ctx.close(); } catch {}
    this.onLevel(0);
  }

  _newRecorder() {
    const chunks = [];
    const rec = new MediaRecorder(this.stream, this.mime ? { mimeType: this.mime } : undefined);
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec._chunks = chunks;
    rec.start(250);
    this.rec = rec;
    this.recStart = performance.now();
    this.speechStart = null;
    this.lastVoice = 0;
  }

  _cut(send) {
    const rec = this.rec;
    const speechMs = this.lastVoice - (this.speechStart || this.lastVoice);
    rec.onstop = () => {
      if (send && speechMs > 350) {
        const blob = new Blob(rec._chunks, { type: rec.mimeType || 'audio/webm' });
        this.onUtterance(blob, rec.mimeType || 'audio/webm');
      }
    };
    rec.stop();
    if (this.running) this._newRecorder();
  }

  _tick() {
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    const now = performance.now();

    // Adaptive noise floor: drifts down fast, up slowly.
    if (rms < this.noiseFloor) this.noiseFloor = this.noiseFloor * 0.9 + rms * 0.1;
    else this.noiseFloor = this.noiseFloor * 0.999 + rms * 0.001;
    const threshold = Math.max(0.008, this.noiseFloor * 3);
    const voice = rms > threshold;
    this.onLevel(Math.min(1, rms * 12));

    if (voice) {
      this.lastVoice = now;
      if (this.speechStart == null) { this.speechStart = now; this.onSpeechStart(); }
      this.speaking = true;
    }

    if (this.speechStart != null) {
      const quiet = now - this.lastVoice;
      if (quiet > this.silenceMs) { this.speaking = false; this._cut(true); }
      else if (now - this.speechStart > 25000) { this._cut(true); } // very long question: cut anyway
    } else if (now - this.recStart > 6000) {
      this._cut(false); // only silence so far, throw it away
    }
  }
}

async function getSystemAudioStream() {
  // Main process answers this with { audio: 'loopback' } (macOS 13+).
  const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  display.getVideoTracks().forEach((t) => t.stop());
  const audio = display.getAudioTracks();
  if (!audio.length) throw new Error('System audio nahi mila. System Settings → Privacy → Screen & System Audio Recording mein InterviewMate allow karo.');
  return new MediaStream(audio);
}

async function getMicStream() {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  });
}

window.Listener = Listener;
window.getSystemAudioStream = getSystemAudioStream;
window.getMicStream = getMicStream;
