# InterviewMate

Real-time AI interview assistant (college project). Ye call ki awaaz sunta hai, interviewer ka sawaal text mein badalta hai, aur ek floating window mein short, insaan jaisa jawab dikhata hai.

## Features
- **Viva tab (live):** system audio (Zoom/Meet/Teams) sunta hai → OpenAI transcription → short jawab, jo likhte-likhte screen pe aata hai
- **Insaan jaisa jawab:** first person, 2–4 lines, resume aur job description ke hisaab se (English ya Hinglish)
- **Floating overlay:** hamesha sabse upar, drag/resize, opacity slider, click-through mode
- **Solve screen (⌘⇧S):** screenshot leke coding/MCQ sawaal ka solution
- **MCQ tab:** topic chuno (Aptitude, DSA, DBMS, OS, OOP, Networks, JS ya custom), AI-generated ya built-in offline questions. Khud answer do (A–D keys) ya **Auto-Solve** dabao: AI har sawaal padhta hai, answer chunta hai, reason dikhata hai aur apne aap next pe jaata hai. End mein score, time aur AI accuracy. Ye sirf app ke andar wale quiz pe chalta hai.
- **Quick Answer (MCQ tab):** question + options paste karo, ya ⌘⇧V (clipboard) / ⌘⇧A (screen read) dabao → bada option letter (A/B/C/D), correct option, ek line reason, aur kitne second lage.
- **Demo mode:** AI interviewer khud sawaal bolta hai aur app live jawab dikhati hai, college demo ke liye
- **History + feedback:** har session save hota hai, aur "Get feedback" se coach-style review milta hai
- **Privacy mode (optional):** window screen recording mein nahi dikhti (macOS ka content-protection setting)
- API key Mac ke Keychain-backed `safeStorage` se encrypted rehti hai

## Requirements
- macOS 13 Ventura ya naya (system audio ke liye)
- Node.js 20+ → https://nodejs.org
- OpenAI API key → https://platform.openai.com/api-keys (minimum $5 credit)

## One-command install / update (Apple Silicon Mac)
```bash
cd ~/Downloads && (git clone https://github.com/vishalpandit68156/interviewmate interviewmate-latest || git -C interviewmate-latest pull) && cd interviewmate-latest && npm install && npm run deploy
```
Ye latest code laata hai, app build karta hai, `/Applications/InterviewMate.app` replace karta hai aur app khol deta hai. Intel Mac: last mein `npm run deploy:intel`.

## Setup (pehli baar)
```bash
cd interviewmate
npm install
npm start          # dev mode mein chalao
```

### .app banana (recommended, isse system-audio permission sahi milti hai)
```bash
npm run dist          # Apple Silicon (M1/M2/M3/M4)
npm run dist:intel    # Intel Mac
```
`dist/` folder mein `.dmg` banegi. Usse install karo. Pehli baar kholte waqt **right-click → Open** karna (app App Store se nahi hai, isliye Mac warning dega).

### Permissions
Pehli baar "Start listening" dabane pe Mac permission maangega:
- **System Settings → Privacy & Security → Screen & System Audio Recording** → InterviewMate ✅
- **Microphone** → InterviewMate ✅ (sirf tab, jab "Meri awaaz bhi transcript karo" on ho)

Permission dene ke baad app ek baar band karke dobara kholo.

> Dev mode (`npm start`) mein permission "Electron" naam se maangi jaati hai, aur macOS 14.2+ pe kabhi-kabhi system audio khali aata hai. Aisa ho to `npm run dist` wala .app use karo.

## Use kaise karein
1. **Settings** → API key paste → resume aur job description paste → **Save**
2. **Live** → **Start listening** → call chalao
3. Interviewer ke chup hote hi (~1 second) jawab aa jayega. Kisi jawab pe **Shorter** ya **Regenerate** bhi kar sakte ho.
4. Session khatam → **History** → session kholo → **Get feedback**

## Shortcuts
| Shortcut | Kaam |
|---|---|
| ⌘⇧L | Listening start/stop |
| ⌘⇧↩ | Abhi jawab do |
| ⌘⇧S | Screen ka sawaal solve karo |
| ⌘⇧A | Quick Answer: screen padh ke option batao |
| ⌘⇧V | Quick Answer: clipboard wala MCQ solve karo |
| Esc / ⌘⇧X | Chal raha answer stop karo |
| ⌘⇧H | Window hide/show |
| ⌘⇧M | Click-through on/off |
| ⌘⇧ + arrows | Window move karo |

## Kharcha (approx)
| Setup | 30 min call |
|---|---|
| gpt-4o-mini-transcribe + gpt-4.1-mini (default) | ≈ ₹10 |
| gpt-4o-transcribe + gpt-4.1 | ≈ ₹20 |

Lambi chuppi (silence) ka audio bheja hi nahi jaata, isliye asal kharcha aur bhi kam aata hai.

## Demo tips
- **Demo tab** → Generate questions → **Run all**: poora interview apne aap chalta hai.
- Real audio dikhana ho to Live mein listening on karo aur YouTube pe koi mock interview video chalao.
- Headphones lagao, taaki speaker ki awaaz mic mein na jaaye.

## Architecture
```
renderer (UI)                    main process                  OpenAI
─────────────                    ────────────                  ──────
getDisplayMedia (loopback) ─┐
getUserMedia (mic) ─────────┤
Listener: VAD + MediaRecorder│
  utterance .webm ──────────┼──► ai:transcribe ──────────────► /audio/transcriptions
                            │                                   (gpt-4o-mini-transcribe)
  question text ────────────┼──► ai:answer (stream) ─────────► /chat/completions
  ◄── ai:delta tokens ──────┘                                   (gpt-4.1-mini)
Solve screen ──────────────────► desktopCapturer → vision ────► /chat/completions (gpt-4.1)
History ◄──────────────────────► userData/sessions/*.json
```
- `main.js`: window, shortcuts, settings, OpenAI calls (key renderer tak kabhi nahi jaati)
- `preload.js`: safe IPC bridge
- `renderer/audio.js`: voice-activity detection, utterance cutting
- `renderer/app.js`: UI, live pipeline, demo, history, settings

## Files kahan save hoti hain
`~/Library/Application Support/InterviewMate/`: `settings.json` aur `sessions/`

## For the college: how to detect tools like this
This project shows what an AI exam/interview helper can do. These are signals an exam or interview system can use to catch one:

1. **Running processes and windows.** A lockdown browser or proctoring agent can list running apps (Electron apps, anything with "AI", "copilot", "interview" in the name) and block the test until they are closed.
2. **Screen-recording and audio-capture permissions.** On macOS, apps granted *Screen & System Audio Recording* show up in System Settings and in the purple recording indicator. A proctoring agent can check this list.
3. **Hidden windows.** Windows that use content protection (like this app's Privacy mode) appear black or missing in screen share, but are still listed by the OS window server. A desktop proctoring agent can enumerate windows and flag protected ones.
4. **Focus and timing patterns.** Each answer coming after a near-identical delay (screen read + AI ≈ 2–5 s), focus leaving the test window, or copy events on question text.
5. **Copy/paste events.** Test pages can block or log copy of question text and clipboard reads.
6. **Network traffic.** On a college network, calls to `api.openai.com` and other AI APIs during an exam slot can be logged or blocked.
7. **Webcam and audio.** Eyes repeatedly moving to one corner of the screen, or reading-style speech, in proctored video.
8. **Question design.** Image-based or randomized questions, per-student variants, and short per-question timers make AI help slower and less reliable.
