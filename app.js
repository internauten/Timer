'use strict';

const CONFIG_KEY = 'timer.config';
const RUN_KEY = 'timer.run';
const DEFAULTS = { duration: 60, pause: 0, reps: 3, sound: true };
const MAX_REPS = 99;

const $ = (id) => document.getElementById(id);
const ui = {
  title: $('title'),
  progress: $('progress'),
  round: $('round'),
  time: $('time'),
  total: $('total'),
  status: $('status'),
  settings: $('settings'),
  hours: $('hours'),
  minutes: $('minutes'),
  seconds: $('seconds'),
  pauseMinutes: $('pauseMinutes'),
  pauseSeconds: $('pauseSeconds'),
  reps: $('reps'),
  sound: $('sound'),
  primary: $('primary'),
  reset: $('reset'),
};

/* ---------- Zustand ---------- */

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Speicher nicht verfügbar (z. B. privater Modus): Timer läuft trotzdem.
  }
}

const config = { ...DEFAULTS, ...load(CONFIG_KEY) };

// null = bereit. Sonst: { status, duration, pause (ms), reps, startedAt, elapsed (ms) }
let run = load(RUN_KEY);
if (run) run.pause ??= 0; // Gespeicherter Lauf aus einer Version ohne Pause

// Die Pause liegt nur zwischen den Durchgängen, nicht nach dem letzten.
function totalMs({ duration, pause, reps }) {
  return duration * reps + pause * (reps - 1);
}

// Die Zeit wird immer aus der Systemuhr berechnet. So bleibt der Timer auch dann
// genau, wenn der Browser die App im Hintergrund drosselt oder neu lädt.
function elapsedMs() {
  if (!run) return 0;
  const value = run.status === 'running' ? Date.now() - run.startedAt : run.elapsed;
  return Math.min(Math.max(value, 0), totalMs(run));
}

// Wo steht der Timer nach «elapsed» Millisekunden?
function position(timer, elapsed) {
  const { duration, pause, reps } = timer;
  if (elapsed >= totalMs(timer)) {
    return { phase: 'work', rep: reps, length: duration, remaining: 0 };
  }
  const cycle = duration + pause;
  const index = Math.floor(elapsed / cycle);
  const inCycle = elapsed - index * cycle;
  return inCycle < duration
    ? { phase: 'work', rep: index + 1, length: duration, remaining: duration - inCycle }
    : { phase: 'rest', rep: index + 1, length: pause, remaining: cycle - inCycle };
}

// Alle Zeitpunkte, an denen ein Signal fällig ist, in zeitlicher Reihenfolge.
function signals({ duration, pause, reps }) {
  const list = [];
  for (let k = 0; k < reps; k++) {
    const start = k * (duration + pause);
    if (k > 0 && pause > 0) list.push({ at: start, type: 'restEnd' });
    list.push({ at: start + duration, type: k < reps - 1 ? 'repEnd' : 'finish' });
  }
  return list;
}

function passedSignals() {
  if (!run) return [];
  const elapsed = elapsedMs();
  return signals(run).filter((signal) => signal.at <= elapsed);
}

let lastPassed = passedSignals().length;

/* ---------- Ton ---------- */

let audio = null;
let scheduled = [];

// Muss mindestens einmal aus einer Benutzeraktion heraus aufgerufen werden.
function unlockAudio() {
  if (!config.sound) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audio) {
    // iOS ab 16.4: Ton auch bei aktiviertem Stummschalter abspielen.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    audio = new Ctx();
    audio.addEventListener('statechange', () => {
      if (audio.state === 'running') scheduleSounds();
    });
  }
  // Ist der Ton noch blockiert, plant der statechange-Listener nach dem Start ein.
  if (audio.state === 'running') scheduleSounds();
  else audio.resume().catch(() => {});
}

function beep(at, frequency, length) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'triangle';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.8, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(at);
  osc.stop(at + length + 0.05);
  scheduled.push(osc);
}

function cancelSounds() {
  for (const osc of scheduled) {
    osc.onended = null;
    try { osc.stop(); } catch { /* bereits beendet */ }
    osc.disconnect();
  }
  scheduled = [];
}

// Alle Signale werden im Voraus auf der Audio-Uhr eingeplant. Diese läuft auch
// weiter, wenn JavaScript-Timer im Hintergrund gebremst werden.
function scheduleSounds() {
  if (!audio) return;
  cancelSounds();
  if (!config.sound || !run || run.status !== 'running') return;

  const elapsed = elapsedMs();
  for (const signal of signals(run)) {
    const offset = (signal.at - elapsed) / 1000;
    if (offset > 0) playSignal(signal.type, audio.currentTime + offset);
  }
}

function playSignal(type, at) {
  if (type === 'repEnd') {
    beep(at, 880, 0.25);
    beep(at + 0.3, 880, 0.25);
  } else if (type === 'restEnd') {
    beep(at, 1319, 0.6); // Ein langer, hoher Ton: weiter geht's
  } else {
    for (let i = 0; i < 3; i++) {
      beep(at + i * 0.9, 880, 0.2);
      beep(at + i * 0.9 + 0.22, 1109, 0.2);
      beep(at + i * 0.9 + 0.44, 1319, 0.4);
    }
  }
}

/* ---------- Bildschirm wach halten ---------- */

let wakeLock = null;
let wakeLockPending = false;

async function syncWakeLock() {
  const wanted = () => run?.status === 'running' && document.visibilityState === 'visible';
  if (!('wakeLock' in navigator) || wakeLockPending) return;

  if (wanted() && !wakeLock) {
    wakeLockPending = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => {
        if (wakeLock === lock) wakeLock = null;
      });
      wakeLock = lock;
    } catch {
      // Z. B. im Energiesparmodus abgelehnt.
    }
    wakeLockPending = false;
  }

  if (!wanted() && wakeLock) {
    const lock = wakeLock;
    wakeLock = null;
    lock.release().catch(() => {});
  }
}

/* ---------- Anzeige ---------- */

function format(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const mmss = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return h > 0 ? `${h}:${mmss}` : mmss;
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function render() {
  const status = run ? run.status : 'idle';
  const timer = run ?? {
    duration: config.duration * 1000,
    pause: config.pause * 1000,
    reps: config.reps,
  };
  const elapsed = elapsedMs();
  const done = status === 'done';

  const { phase, rep, length, remaining } = run
    ? position(timer, elapsed)
    : { phase: 'work', rep: 1, length: timer.duration, remaining: timer.duration };
  const remainingTotal = totalMs(timer) - elapsed;
  const time = format(Math.ceil(remaining / 1000));

  let round = `${timer.reps} × ${format(timer.duration / 1000)}`;
  if (run) {
    round = phase === 'rest'
      ? `Dann ${rep + 1} von ${timer.reps}`
      : `Durchgang ${rep} von ${timer.reps}`;
  }

  document.body.dataset.status = status;
  document.body.dataset.phase = phase;
  let title = phase === 'rest' ? 'Pause' : 'Übung';
  if (status === 'idle') title = 'Start';
  if (done) title = 'Ende';

  setText(ui.title, title);
  setText(ui.time, time);
  ui.time.classList.toggle('long', time.length > 5);
  setText(ui.round, round);
  setText(ui.total, `${run ? 'Noch' : 'Total'} ${format(Math.ceil(remainingTotal / 1000))}`);
  setText(ui.status, status === 'paused' ? 'Angehalten' : '');

  // Der Ring läuft ab: voll zu Beginn, leer am Ende eines Abschnitts.
  const fraction = length > 0 ? remaining / length : 0;
  ui.progress.style.strokeDashoffset = String(done ? 0 : 100 * (1 - fraction));
  ui.progress.style.visibility = fraction > 0 || done ? 'visible' : 'hidden';

  document.title = status === 'running' || status === 'paused' ? `${time} – Timer` : 'Timer';

  ui.settings.hidden = status !== 'idle';
  setText(ui.primary, { idle: 'Start', running: 'Anhalten', paused: 'Weiter', done: 'Nochmal' }[status]);
  ui.primary.disabled = status === 'idle' && config.duration === 0;
  ui.reset.disabled = status === 'idle';
}

function signalUser(type) {
  document.body.classList.remove('flash');
  void document.body.offsetWidth; // Animation neu starten
  document.body.classList.add('flash');
  navigator.vibrate?.({
    repEnd: [300, 100, 300],
    restEnd: [600],
    finish: [400, 150, 400, 150, 800],
  }[type]);
}

/* ---------- Ablauf ---------- */

let ticker = null;

function tick() {
  if (run?.status === 'running') {
    const passed = passedSignals();
    if (passed.length > lastPassed) {
      lastPassed = passed.length;
      signalUser(passed.at(-1).type);
    }
    if (elapsedMs() >= totalMs(run)) {
      run = { ...run, status: 'done', elapsed: totalMs(run) };
      save(RUN_KEY, run);
      stopTicker();
      syncWakeLock();
      // Die eingeplanten Schlusstöne laufen noch aus.
    }
  }
  render();
}

function startTicker() {
  if (ticker === null) ticker = setInterval(tick, 100);
}

function stopTicker() {
  clearInterval(ticker);
  ticker = null;
}

function apply(next) {
  run = next;
  lastPassed = passedSignals().length;
  save(RUN_KEY, run);
  if (run?.status === 'running') startTicker();
  else stopTicker();
  syncWakeLock();
  render();
}

function start() {
  readSettings();
  if (config.duration === 0) return;
  cancelSounds();
  apply({
    status: 'running',
    duration: config.duration * 1000,
    pause: config.pause * 1000,
    reps: config.reps,
    startedAt: Date.now(),
    elapsed: 0,
  });
  unlockAudio();
}

function pause() {
  const elapsed = elapsedMs();
  cancelSounds();
  apply({ ...run, status: 'paused', elapsed });
}

function resume() {
  apply({ ...run, status: 'running', startedAt: Date.now() - run.elapsed });
  unlockAudio();
}

function reset() {
  cancelSounds();
  apply(null);
}

/* ---------- Einstellungen ---------- */

function clamp(value, min, max) {
  const number = Math.trunc(Number(value));
  return Number.isFinite(number) ? Math.min(Math.max(number, min), max) : min;
}

function readSettings() {
  config.duration =
    clamp(ui.hours.value, 0, 23) * 3600 +
    clamp(ui.minutes.value, 0, 59) * 60 +
    clamp(ui.seconds.value, 0, 59);
  config.pause =
    clamp(ui.pauseMinutes.value, 0, 59) * 60 +
    clamp(ui.pauseSeconds.value, 0, 59);
  config.reps = clamp(ui.reps.value, 1, MAX_REPS);
  save(CONFIG_KEY, config);
}

function writeSettings() {
  ui.hours.value = Math.floor(config.duration / 3600);
  ui.minutes.value = Math.floor((config.duration % 3600) / 60);
  ui.seconds.value = config.duration % 60;
  ui.pauseMinutes.value = Math.floor(config.pause / 60);
  ui.pauseSeconds.value = config.pause % 60;
  ui.reps.value = config.reps;
  ui.sound.checked = config.sound;
}

ui.settings.addEventListener('input', () => {
  readSettings();
  render();
});

// Erst beim Verlassen des Felds korrigieren, damit das Tippen nicht gestört wird.
ui.settings.addEventListener('change', () => {
  readSettings();
  writeSettings();
  render();
});

ui.settings.addEventListener('focusin', (event) => event.target.select?.());

ui.settings.addEventListener('submit', (event) => event.preventDefault());

ui.settings.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.matches('input')) {
    event.preventDefault();
    start();
  }
});

ui.settings.addEventListener('click', (event) => {
  const step = Number(event.target.dataset.step);
  if (!step) return;
  ui.reps.value = clamp(Number(ui.reps.value) + step, 1, MAX_REPS);
  readSettings();
  render();
});

ui.sound.addEventListener('change', () => {
  config.sound = ui.sound.checked;
  save(CONFIG_KEY, config);
  if (config.sound) unlockAudio();
  else cancelSounds();
});

ui.primary.addEventListener('click', () => {
  const status = run?.status;
  if (status === 'running') pause();
  else if (status === 'paused') resume();
  else start();
});

ui.reset.addEventListener('click', reset);

/* ---------- Hilfe ---------- */

const helpDialog = $('helpDialog');
if (typeof helpDialog.showModal === 'function') {
  $('help').addEventListener('click', () => helpDialog.showModal());
  // Ein Klick neben das Fenster (auf den abgedunkelten Hintergrund) schliesst es.
  helpDialog.addEventListener('click', (event) => {
    if (event.target === helpDialog) helpDialog.close();
  });
} else {
  $('help').hidden = true;
}

/* ---------- Lebenszyklus ---------- */

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    // Nach dem Hintergrund: ohne Nachholsignale auf den aktuellen Stand springen.
    lastPassed = passedSignals().length;
    if (run?.status === 'running' && audio) unlockAudio();
    tick();
  }
  syncWakeLock();
});

// Nach einem Neuladen (oder einer Unterbrechung unter iOS) darf der Ton erst
// nach einer Berührung wieder starten.
document.addEventListener('pointerdown', () => {
  if (run?.status === 'running' && audio?.state !== 'running') unlockAudio();
});

writeSettings();
tick();
if (run?.status === 'running') {
  startTicker();
  syncWakeLock();
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => {
    console.warn('Service Worker konnte nicht registriert werden:', error);
  });
}
