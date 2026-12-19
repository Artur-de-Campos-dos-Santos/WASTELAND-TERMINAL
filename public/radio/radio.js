const stationParam = new URLSearchParams(location.search).get("station");
const MEDIEVAL = stationParam === "medieval";
const VELIKAYA = stationParam === "velikaya";
const HIDDEN = MEDIEVAL || VELIKAYA;

// Hidden stations play locally: no socket, no server state machine.
const socket = HIDDEN ? { on() {}, emit() {} } : io();
const audio = new Audio();

const titleEl = document.getElementById("track-title");
const typeEl = document.getElementById("track-type");
const overlay = document.getElementById("overlay");

let started = false;
let endedEmitted = false;
audio.volume = 0.75;

// --- Hidden medieval station ---
let medievalTracks = [];
let medievalQueue = [];
let medievalTimer = null;
let medievalActive = false;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function setupHiddenUi(id, name, overlaySub, djName) {
  document.title = name;
  document.querySelector(".overlay-sub").textContent = overlaySub;
  document.querySelector(".dj-name").textContent = djName;

  const list = document.querySelector(".options");
  const deltaInput = list.querySelector("input");
  deltaInput.checked = false;
  deltaInput.id = "station-delta";
  deltaInput.nextElementSibling.htmlFor = "station-delta";
  deltaInput.addEventListener("change", () => {
    location.href = "/radio";
  });

  const li = document.createElement("li");
  li.innerHTML =
    `<input type="checkbox" id="station-${id}" checked>` +
    `<label for="station-${id}">${name}</label>`;
  list.insertBefore(li, list.querySelector(".disabled"));

  li.querySelector("input").addEventListener("change", (e) => {
    if (!e.target.checked) location.href = "/radio";
  });
}

function setupVelikayaUi() {
  setupHiddenUi("velikaya", "Radio Великая Родина", "RADIO ВЕЛИКАЯ РОДИНА", "Yefim");
  document.querySelector(".overlay-text").textContent = "НАЖМИТЕ, ЧТОБЫ ВКЛЮЧИТЬ";
  document.querySelector(".track-label").textContent = "СЕЙЧАС ИГРАЕТ:";
  titleEl.textContent = "Ожидание...";
  typeEl.textContent = "";
}

async function startMedieval() {
  try {
    const response = await fetch("/api/radio/medieval");
    const data = await response.json();
    medievalTracks = data.tracks || [];
  } catch (err) {
    console.warn("[RADIO] Could not load medieval playlist:", err.message);
    medievalTracks = [];
  }

  if (medievalTracks.length === 0) {
    titleEl.textContent = "Aguardando...";
    console.warn("[RADIO] Medieval playlist is empty — add audio to public/radio/music-medieval/");
    return;
  }

  medievalActive = true;
  medievalQueue = shuffle(medievalTracks);
  nextMedieval();
}

function nextMedieval() {
  if (medievalQueue.length === 0) medievalQueue = shuffle(medievalTracks);
  const track = medievalQueue.shift();

  clearTimeout(medievalTimer);
  titleEl.textContent = track.title;
  typeEl.textContent = "";
  endedEmitted = false;
  audio.src = track.filePath;
  audio.load();
  audio.play().catch((err) => {
    console.warn("[RADIO] Could not play medieval track:", err.message);
  });
  medievalTimer = setTimeout(() => {
    console.log("[RADIO] Fallback fired for medieval track");
    audio.pause();
    nextMedieval();
  }, 240000);
}

// --- Hidden velikaya station ---
let velikayaTracks = [];
let velikayaFlavors = [];
let velikayaQueue = [];
let velikayaPendingSong = null;
let velikayaPhase = "";
let velikayaTimer = null;
let velikayaActive = false;
let velikayaRadio = null;

// Radio character: narrower band, lower output, faint static/crackle.
function makeStaticBuffer(ctx) {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.5;
    if (Math.random() < 0.0002) data[i] = (Math.random() * 2 - 1) * 3;
  }
  return buffer;
}

function setupVelikayaRadio() {
  if (velikayaRadio) {
    velikayaRadio.resume().catch(() => {});
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const source = ctx.createMediaElementSource(audio);

  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 150;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 4500;
  lowpass.Q.value = 0.7;

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 1800;
  presence.Q.value = 0.9;
  presence.gain.value = 3;

  const output = ctx.createGain();
  output.gain.value = 0.45;

  source.connect(highpass).connect(lowpass).connect(presence).connect(output);
  output.connect(ctx.destination);

  const noise = ctx.createBufferSource();
  noise.buffer = makeStaticBuffer(ctx);
  noise.loop = true;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.value = 2400;
  noiseFilter.Q.value = 0.5;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.0025;
  noise.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
  noise.start();

  velikayaRadio = ctx;
  ctx.resume().catch(() => {});
}

async function startVelikaya() {
  try {
    const response = await fetch("/api/radio/velikaya");
    const data = await response.json();
    velikayaTracks = data.tracks || [];
    velikayaFlavors = data.flavors || [];
  } catch (err) {
    console.warn("[RADIO] Could not load velikaya playlist:", err.message);
    velikayaTracks = [];
  }

  if (velikayaTracks.length === 0) {
    titleEl.textContent = "Ожидание...";
    console.warn("[RADIO] Velikaya playlist is empty — add audio to public/radio/velikaya/music/");
    return;
  }

  velikayaActive = true;
  velikayaQueue = shuffle(velikayaTracks);
  nextVelikaya();
}

function playVelikayaTrack(title, type, filePath, timeoutMs) {
  clearTimeout(velikayaTimer);
  titleEl.textContent = title;
  typeEl.textContent = type;
  endedEmitted = false;
  audio.src = filePath;
  audio.load();
  audio.play().catch((err) => {
    console.warn("[RADIO] Could not play velikaya track:", err.message);
  });
  velikayaTimer = setTimeout(() => {
    console.log("[RADIO] Fallback fired for velikaya track");
    audio.pause();
    onVelikayaEnded();
  }, timeoutMs);
}

function playVelikayaSong(song) {
  velikayaPhase = "song";
  playVelikayaTrack(song.title, "", song.filePath, 240000);
}

function nextVelikaya() {
  if (velikayaQueue.length === 0) velikayaQueue = shuffle(velikayaTracks);
  const song = velikayaQueue.shift();

  if (song.flavorPath && Math.random() < 0.3) {
    velikayaPendingSong = song;
    velikayaPhase = "intro";
    playVelikayaTrack("Yefim", "[ КОММЕНТАРИЙ ]", song.flavorPath, 45000);
    return;
  }
  playVelikayaSong(song);
}

function onVelikayaEnded() {
  clearTimeout(velikayaTimer);
  if (velikayaPhase === "intro") {
    const song = velikayaPendingSong;
    velikayaPendingSong = null;
    if (song) playVelikayaSong(song);
    else nextVelikaya();
    return;
  }
  if (velikayaPhase === "song" && velikayaFlavors.length > 0 && Math.random() < 0.15) {
    velikayaPhase = "flavor";
    const filePath = velikayaFlavors[Math.floor(Math.random() * velikayaFlavors.length)];
    playVelikayaTrack("Yefim", "[ КОММЕНТАРИЙ ]", filePath, 45000);
    return;
  }
  nextVelikaya();
}

if (MEDIEVAL) setupHiddenUi("medieval", "Rádio Medieval", "RÁDIO MEDIEVAL", "O Trovador");
if (VELIKAYA) setupVelikayaUi();

// --- Click to Start ---
overlay.addEventListener("click", () => {
  started = true;
  overlay.classList.add("hidden");
  if (MEDIEVAL) {
    startMedieval();
    return;
  }
  if (VELIKAYA) {
    setupVelikayaRadio();
    startVelikaya();
    return;
  }
  socket.emit("radio:clientReady");
  if (window._pendingTrack) {
    playTrack(window._pendingTrack);
    window._pendingTrack = null;
  }
});

// --- Track type labels ---
const TYPE_LABELS = {
  song: "",
  "news-transition": "[ TRANSIÇÃO ]",
  news: "[ NOTÍCIAS ]",
  "news-end": "[ FIM DAS NOTÍCIAS ]",
  flavor: "[ COMENTÁRIO ]",
  "music-flavor": "[ COMENTÁRIO ]",
};

// --- Play audio ---
function playTrack(track) {
  console.log("[RADIO] Playing:", track.type, track.title, track.filePath);
  titleEl.textContent = track.title;
  typeEl.textContent = TYPE_LABELS[track.type] || "";
  endedEmitted = false;
  audio.src = track.filePath;
  audio.load();
  audio.play().then(() => {
    console.log("[RADIO] Playback started successfully");
  }).catch((err) => {
    console.warn("[RADIO] Could not play:", err.message);
  });
}

// --- Emit track ended (with dedup) ---
function emitTrackEnded() {
  if (HIDDEN) return;
  if (endedEmitted) return;
  endedEmitted = true;
  console.log("[RADIO] Track ended, notifying server");
  socket.emit("radio:trackEnded");
}

// --- Audio events ---
audio.addEventListener("ended", () => {
  console.log("[RADIO] 'ended' event fired");
  if (medievalActive) {
    clearTimeout(medievalTimer);
    nextMedieval();
    return;
  }
  if (velikayaActive) {
    onVelikayaEnded();
    return;
  }
  emitTrackEnded();
});

audio.addEventListener("error", (e) => {
  console.error("[RADIO] Audio error:", audio.error?.code, audio.error?.message);
});

audio.addEventListener("stalled", () => {
  console.warn("[RADIO] Audio stalled - buffering");
});

audio.addEventListener("canplay", () => {
  console.log("[RADIO] Audio canplay, duration:", audio.duration);
});

// Fallback: timeupdate detects end even if 'ended' doesn't fire
audio.addEventListener("timeupdate", () => {
  if (audio.duration && audio.currentTime >= audio.duration - 0.1 && audio.duration > 1) {
    emitTrackEnded();
  }
});

// --- Socket Events ---
socket.on("radio:play", (track) => {
  console.log("[RADIO] Received radio:play:", track.type, track.title);
  if (started) {
    playTrack(track);
  } else {
    titleEl.textContent = track.title;
    typeEl.textContent = TYPE_LABELS[track.type] || "";
    window._pendingTrack = track;
  }
});

socket.on("radio:sync", (track) => {
  if (!track) {
    titleEl.textContent = "Aguardando...";
    typeEl.textContent = "";
    return;
  }
  titleEl.textContent = track.title;
  typeEl.textContent = TYPE_LABELS[track.type] || "";
  window._pendingTrack = track;
});

// --- Wave animation (Canvas) ---
const canvas = document.querySelector(".wave-canvas");
const ctx = canvas.getContext("2d");
let frame = 0;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * 2;
  canvas.height = rect.height * 2;
  ctx.scale(2, 2);
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

const waves = [
  { amp: 90, freq: 0.015, speed: 3.5, lineWidth: 3, alpha: 0.9 },
  { amp: 130, freq: 0.02, speed: 2.5, lineWidth: 2, alpha: 0.5 },
  { amp: 170, freq: 0.025, speed: 4.5, lineWidth: 1.5, alpha: 0.3 },
];

function animateWaves() {
  frame += 0.08;
  const w = canvas.width / 2;
  const h = canvas.height / 2;
  const mid = h / 2;

  ctx.clearRect(0, 0, w, h);

  for (const wave of waves) {
    ctx.beginPath();
    ctx.strokeStyle = `rgba(0, 230, 50, ${wave.alpha})`;
    ctx.lineWidth = wave.lineWidth;

    for (let x = 0; x <= w; x += 2) {
      const normX = x / w;
      const envelope = Math.sin(normX * Math.PI);
      const noise = Math.sin(x * 0.03 + frame * 1.3) * 0.5
                  + Math.sin(x * 0.07 + frame * 0.7) * 0.3
                  + Math.sin(x * 0.13 + frame * 2.1) * 0.2;
      const amp = wave.amp * envelope * (0.6 + Math.abs(noise) * 0.5);
      const y = mid + Math.sin(normX * 12 + frame * wave.speed) * amp
              + noise * 30;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  requestAnimationFrame(animateWaves);
}
animateWaves();

// --- Custom Cursor ---
const cursorEl = document.querySelector(".cursor");
let mouseX = 0, mouseY = 0;

document.addEventListener("mousemove", (e) => {
  mouseX = e.pageX;
  mouseY = e.pageY;
});

function drawCursor() {
  cursorEl.style.left = mouseX + "px";
  cursorEl.style.top = mouseY + "px";
  requestAnimationFrame(drawCursor);
}
drawCursor();

const hoverTargets = document.querySelectorAll("a, button, label, input");
for (const el of hoverTargets) {
  el.addEventListener("mouseenter", () => {
    cursorEl.classList.remove("cursor-default");
    cursorEl.classList.add("cursor-active");
  });
  el.addEventListener("mouseleave", () => {
    cursorEl.classList.remove("cursor-active");
    cursorEl.classList.add("cursor-default");
  });
}

const inputTargets = document.querySelectorAll("input, textarea");
for (const el of inputTargets) {
  el.addEventListener("mouseenter", () => {
    cursorEl.classList.add("cursor-input");
  });
  el.addEventListener("mouseleave", () => {
    cursorEl.classList.remove("cursor-input");
  });
}
