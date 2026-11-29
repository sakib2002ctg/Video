const ASCII_RAMP = " .,:;-~=+*i!l1tfjrxnuvczoahkbdpqwmZO0QLCJUXY#%&8BWM@";
const CODE_SNIPPET =
  "const render=(t)=>{ctx.drawImage(bg,0,0);for(const c of cells){const p=ease(t);ctx.fillText(c.ch,c.x,c.y);}requestAnimationFrame(render);};";
const RECORD_PREROLL_MS = 200;

// Syntax-highlighted code lines typed out during the VS Code Reel Intro
const INTRO_CODE_LINES = [
  [{ t: "import ", c: "#c084fc" }, { t: "{ renderAscii } ", c: "#e4e4e7" }, { t: "from ", c: "#c084fc" }, { t: "'./engine'", c: "#86efac" }],
  [{ t: "const ", c: "#c084fc" }, { t: "RAMP ", c: "#93c5fd" }, { t: "= ", c: "#94a3b8" }, { t: '" .,:;-~=+*#%@"', c: "#86efac" }],
  [{ t: "const ", c: "#c084fc" }, { t: "CELL ", c: "#93c5fd" }, { t: "= ", c: "#94a3b8" }, { t: "3", c: "#fdba74" }, { t: "; // micro-HD", c: "#64748b" }],
  [],
  [{ t: "async function ", c: "#c084fc" }, { t: "revealPortrait", c: "#60a5fa" }, { t: "(img) {", c: "#e4e4e7" }],
  [{ t: "  const ", c: "#c084fc" }, { t: "mask ", c: "#e4e4e7" }, { t: "= ", c: "#94a3b8" }, { t: "await ", c: "#c084fc" }, { t: "segmentAI", c: "#60a5fa" }, { t: "(img);", c: "#e4e4e7" }],
  [{ t: "  const ", c: "#c084fc" }, { t: "cells ", c: "#e4e4e7" }, { t: "= ", c: "#94a3b8" }, { t: "sampleRGB", c: "#60a5fa" }, { t: "(img, mask);", c: "#e4e4e7" }],
  [{ t: "  return ", c: "#c084fc" }, { t: "assemblePieces", c: "#60a5fa" }, { t: "(cells, {", c: "#e4e4e7" }],
  [{ t: "    breeze: ", c: "#93c5fd" }, { t: "true", c: "#fdba74" }, { t: ", fps: ", c: "#93c5fd" }, { t: "60", c: "#fdba74" }],
  [{ t: "  });", c: "#e4e4e7" }],
  [{ t: "}", c: "#e4e4e7" }],
  [],
  [{ t: "> ", c: "#4ade80" }, { t: "npm run dev ", c: "#f4f4f5" }, { t: "--port 5173", c: "#a5b4fc" }],
  [{ t: "  VITE ready in 118 ms -> launching...", c: "#4ade80" }],
];

const TERMINAL_BOOT_LINES = [
  "$ init ascii-portrait-studio --hd 1080p",
  "[ok] loading AI selfie segmentation...",
  "[ok] extracting high-contrast luminance map...",
  "[ok] sharpening eyes, contours & hair strands...",
  "[ok] locking 60 FPS piece-assembly physics...",
  "> rendering live portrait...",
];

// --- Studio State ---
let cellSize = 3;
let bgThreshold = 0.45;
let transitionDuration = 1.75;
let hairBreezeStrength = 1.0;
let revealStyle = "converge";
let glyphMode = "ascii";
let customText = "Dilruba Dilnasheen ";
let palette = "true";

// Instagram Reel Director state
let reelMode = true; // 9:16 1080x1920 ON by default for Instagram Reels
let showSafeZone = false;
let introStyle = "vscode"; // vscode | terminal | none
let introSeconds = 3.2;
let cutFx = "glitch"; // glitch | zoom | flash | clean
let showCaptions = true;
let hookText = "My brain at 2am — let's do something unnecessary..";
let revealText = "And somehow it turned interesting..";
let handleText = "";
let cameraPushEnabled = true;
let holdDuration = 3.0;

let removeBg = true;
let colorDepthFill = true;
let showDotGrid = true;
let sparksEnabled = true;
let crtEnabled = false;
let parallaxEnabled = true;
let mouseRippleEnabled = true;
let autoMorph = false;
let beatPulseEnabled = true;
let beatMorphEnabled = false;
let webcamBgEnabled = true;

let stageW = 540;
let stageH = 960;
let backingDpr = 2;

// Photo library
const photos = [];
let activePhotoIdx = -1;

// Portrait cells & playback clock
let staticCells = [];
let hairCells = [];
let staticBaked = false;
let animMode = "assemble"; // assemble | morph
let startTime = performance.now();
let lastAutoMorphTime = performance.now();

// Sequence & Impact FX state
let activeIntroDuration = 0; // >0 while playing a Reel sequence with Intro
let impactTime = -99999; // Timestamp of last Beat-Drop / Morph Cut FX
let sequenceTimers = [];

// Ambient sparks
let sparks = [];

// Pointer & 3D parallax state
const pointer = { x: -9999, y: -9999, active: false, lastMove: 0 };
const parallax = { targetX: 0, targetY: 0, curX: 0, curY: 0 };

// Audio & Beat Engine state
const audioEl = new Audio();
audioEl.crossOrigin = "anonymous";
audioEl.loop = true;
let audioLoaded = false;
let audioObjectUrl = null;
let audioStartOffset = 0;
let audioCtx = null;
let audioSourceNode = null;
let audioAnalyser = null;
let audioDestNode = null;
let audioFreqData = null;
let currentBass = 0;
let lastBeatTrigger = 0;

// Webcam state
let webcamActive = false;
let webcamStream = null;
let webcamVideo = null;
let webcamOffscreen = document.createElement("canvas");
let webcamOffCtx = webcamOffscreen.getContext("2d", { willReadFrequently: true });
let webcamMaskCanvas = null;
let webcamSegBusy = false;
let lastWebcamSegAt = 0;

// MediaPipe & Recorder state
let selfieSeg = null;
let segResolver = null;
let mediaRecorder = null;
let recordedChunks = [];
let recStartTime = 0;
let recTimerInterval = null;
let toastTimer = null;

// DOM & Canvases
const canvas = document.getElementById("ascii-canvas");
const ctx = canvas.getContext("2d");
const bgCanvas = document.createElement("canvas");
const bgCtx = bgCanvas.getContext("2d");
const staticCanvas = document.createElement("canvas");
const staticCtx = staticCanvas.getContext("2d");

const igSafeOverlay = document.getElementById("ig-safe-overlay");
const landing = document.getElementById("landing");
const quickDock = document.getElementById("quick-dock");
const dockMorphBtn = document.getElementById("dock-morph");
const dockExportBtn = document.getElementById("dock-export");
const panel = document.getElementById("panel");
const panelToggle = document.getElementById("panel-toggle");
const recBadge = document.getElementById("rec-badge");
const recTimerEl = document.getElementById("rec-timer");
const photoQueueEl = document.getElementById("photo-queue");
const fileInput = document.getElementById("file-input");
const audioInput = document.getElementById("audio-input");
const toastEl = document.getElementById("toast");

// Reel Tab Controls
const introStyleSelect = document.getElementById("intro-style");
const slIntro = document.getElementById("sl-intro");
const valIntro = document.getElementById("val-intro");
const cutFxSelect = document.getElementById("cut-fx");
const chkCaptions = document.getElementById("chk-captions");
const hookTextInput = document.getElementById("hook-text");
const revealTextInput = document.getElementById("reveal-text");
const handleTextInput = document.getElementById("handle-text");
const chkReel = document.getElementById("chk-reel");
const chkSafe = document.getElementById("chk-safe");
const chkCam = document.getElementById("chk-cam");
const slHold = document.getElementById("sl-hold");
const valHold = document.getElementById("val-hold");

// Style Tab Controls
const revealSelect = document.getElementById("reveal-style");
const glyphSelect = document.getElementById("glyph-mode");
const customTextInput = document.getElementById("custom-text");
const slCell = document.getElementById("sl-cell");
const slCutout = document.getElementById("sl-cutout");
const slSpeed = document.getElementById("sl-speed");
const slBreeze = document.getElementById("sl-breeze");
const valCell = document.getElementById("val-cell");
const valCutout = document.getElementById("val-cutout");
const valSpeed = document.getElementById("val-speed");
const valBreeze = document.getElementById("val-breeze");

const chkBg = document.getElementById("chk-bg");
const chkFill = document.getElementById("chk-fill");
const chkDots = document.getElementById("chk-dots");
const chkSparks = document.getElementById("chk-sparks");
const chkCrt = document.getElementById("chk-crt");
const chkParallax = document.getElementById("chk-parallax");
const chkRipple = document.getElementById("chk-ripple");

// Media Tab Controls
const chkAutoMorph = document.getElementById("auto-morph-chk");
const chkBeatPulse = document.getElementById("chk-beat-pulse");
const chkBeatMorph = document.getElementById("chk-beat-morph");
const chkWebcamBg = document.getElementById("chk-webcam-bg");
const audioNameEl = document.getElementById("audio-name");
const audioPlayBtn = document.getElementById("audio-play-btn");
const audioClearBtn = document.getElementById("audio-clear-btn");
const slAudioStart = document.getElementById("sl-audio-start");
const valAudioStart = document.getElementById("val-audio-start");
const webcamBtn = document.getElementById("webcam-btn");
const recBtn = document.getElementById("rec-btn");

// --- Helpers ---
function showToast(msg, keepOpen = false) {
  if (mediaRecorder && mediaRecorder.state === "recording") return;
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.classList.add("visible");
  if (!keepOpen) {
    toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2200);
  }
}

function hideToast() {
  clearTimeout(toastTimer);
  toastEl.classList.remove("visible");
}

function clearSequenceTimers() {
  sequenceTimers.forEach((id) => clearTimeout(id));
  sequenceTimers = [];
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function initSparks() {
  const count = Math.max(18, Math.min(40, Math.floor((stageW * stageH) / 22000)));
  sparks = [];
  for (let i = 0; i < count; i++) {
    sparks.push({
      x: Math.random() * stageW,
      y: Math.random() * stageH,
      vx: (Math.random() - 0.5) * 0.24,
      vy: -0.18 - Math.random() * 0.34,
      ch: i % 3 === 0 ? "+" : ".",
      alpha: 0.14 + Math.random() * 0.24,
      phase: Math.random() * Math.PI * 2,
    });
  }
}

function updateDockVisibility() {
  const hasContent = activePhotoIdx >= 0 || webcamActive;
  landing.classList.toggle("hidden", hasContent);
  quickDock.classList.toggle("hidden", !hasContent);
  dockMorphBtn.disabled = photos.length < 2 || webcamActive;
  updateSafeZoneVisibility();
}

function updateSafeZoneVisibility() {
  const isRec = mediaRecorder && mediaRecorder.state === "recording";
  igSafeOverlay.classList.toggle("hidden", !showSafeZone || !reelMode || isRec);
}

function hasExistingTransparency(source) {
  const sample = document.createElement("canvas");
  sample.width = 64;
  sample.height = 64;
  const sCtx = sample.getContext("2d");
  sCtx.drawImage(source, 0, 0, 64, 64);
  const data = sCtx.getImageData(0, 0, 64, 64).data;
  let transparent = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 40) transparent++;
  }
  return transparent > 64 * 64 * 0.08;
}

// --- MediaPipe Segmentation ---
function initSegmenter() {
  if (selfieSeg) return selfieSeg;
  if (typeof SelfieSegmentation === "undefined") return null;

  selfieSeg = new SelfieSegmentation({
    locateFile: (file) =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`,
  });
  selfieSeg.setOptions({ modelSelection: 1 });
  selfieSeg.onResults((results) => {
    const mCanvas = document.createElement("canvas");
    mCanvas.width = results.segmentationMask.width;
    mCanvas.height = results.segmentationMask.height;
    const mCtx = mCanvas.getContext("2d");
    mCtx.clearRect(0, 0, mCanvas.width, mCanvas.height);
    mCtx.drawImage(results.segmentationMask, 0, 0, mCanvas.width, mCanvas.height);
    mCtx.globalCompositeOperation = "source-in";
    mCtx.fillStyle = "#ffffff";
    mCtx.fillRect(0, 0, mCanvas.width, mCanvas.height);
    mCtx.globalCompositeOperation = "source-over";

    if (segResolver) {
      const resolve = segResolver;
      segResolver = null;
      resolve(mCanvas);
    } else if (webcamActive) {
      webcamMaskCanvas = mCanvas;
      webcamSegBusy = false;
    }
  });
  return selfieSeg;
}

async function computeAiMask(source, w, h) {
  const seg = initSegmenter();
  if (!seg) return null;

  const maxDim = 720;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const sw = Math.max(64, Math.round(w * scale));
  const sh = Math.max(64, Math.round(h * scale));

  const inputCanvas = document.createElement("canvas");
  inputCanvas.width = sw;
  inputCanvas.height = sh;
  inputCanvas.getContext("2d").drawImage(source, 0, 0, sw, sh);

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      segResolver = null;
      resolve(null);
    }, 15000);

    segResolver = (maskCanvas) => {
      clearTimeout(timeout);
      resolve(maskCanvas);
    };

    seg.send({ image: inputCanvas }).catch(() => {
      clearTimeout(timeout);
      segResolver = null;
      resolve(null);
    });
  });
}

function detectFallbackBackgroundMask(data, cols, rows) {
  const total = cols * rows;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = [];

  const corners = [0, cols - 1, (rows - 1) * cols, rows * cols - 1].map((idx) => [
    data[idx * 4],
    data[idx * 4 + 1],
    data[idx * 4 + 2],
  ]);

  const isSimilarToCorner = (idx) => {
    const p = idx * 4;
    if (data[p + 3] < 40) return true;
    for (let k = 0; k < corners.length; k++) {
      const dr = Math.abs(data[p] - corners[k][0]);
      const dg = Math.abs(data[p + 1] - corners[k][1]);
      const db = Math.abs(data[p + 2] - corners[k][2]);
      if (dr + dg + db < 48) return true;
    }
    return false;
  };

  for (let x = 0; x < cols; x++) queue.push(x, (rows - 1) * cols + x);
  for (let y = 0; y < rows; y++) queue.push(y * cols, y * cols + (cols - 1));

  let head = 0;
  let maskedCount = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    if (visited[idx]) continue;
    visited[idx] = 1;
    if (!isSimilarToCorner(idx)) continue;
    isBg[idx] = 1;
    maskedCount++;

    const x = idx % cols;
    const y = (idx / cols) | 0;
    if (x > 0) queue.push(idx - 1);
    if (x < cols - 1) queue.push(idx + 1);
    if (y > 0) queue.push(idx - cols);
    if (y < rows - 1) queue.push(idx + cols);
  }

  if (maskedCount > total * 0.85) return new Uint8Array(total);
  return isBg;
}

// --- Color, Glyphs & Background Grid ---
function applyPalette(r, g, b, liftedLum) {
  if (palette === "true") return [r, g, b];
  if (palette === "matrix") {
    const rr = Math.round(liftedLum * liftedLum * 120);
    const gg = Math.min(255, Math.round(45 + liftedLum * 210));
    const bb = Math.round(liftedLum * 135);
    return [rr, gg, bb];
  }
  if (palette === "cyber") {
    const t = liftedLum;
    const rr = Math.round(28 + t * 227);
    const gg = Math.round(210 * (1 - t * 0.55) + 35);
    const bb = Math.round(240 - t * 40);
    return [rr, gg, bb];
  }
  if (palette === "gold") {
    const rr = Math.min(255, Math.round(45 + liftedLum * 215));
    const gg = Math.min(255, Math.round(24 + Math.pow(liftedLum, 1.08) * 182));
    const bb = Math.round(14 + Math.pow(liftedLum, 1.6) * 95);
    return [rr, gg, bb];
  }
  const v = Math.min(255, Math.round(22 + Math.pow(liftedLum, 0.9) * 233));
  return [v, v, v];
}

function getGlyphFont(sizeOverride = null) {
  const cs = sizeOverride || cellSize;
  const mult = glyphMode === "ascii" ? 1.48 : 1.32;
  const fontSize = Math.max(4, Math.round(cs * mult));
  return `700 ${fontSize}px "JetBrains Mono", "Fira Code", Consolas, monospace`;
}

function getActiveTextStream() {
  if (glyphMode === "binary") return "0100110101100101";
  if (glyphMode === "code") return CODE_SNIPPET;
  const cleaned = (customText || "ASCII ").replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned + " · " : "ASCII · ";
}

function rebuildBackgroundGrid() {
  bgCanvas.width = stageW * backingDpr;
  bgCanvas.height = stageH * backingDpr;
  bgCtx.setTransform(backingDpr, 0, 0, backingDpr, 0, 0);

  staticCanvas.width = stageW * backingDpr;
  staticCanvas.height = stageH * backingDpr;
  staticCtx.setTransform(backingDpr, 0, 0, backingDpr, 0, 0);
  staticBaked = false;

  bgCtx.fillStyle = "#08080c";
  bgCtx.fillRect(0, 0, stageW, stageH);

  if (!showDotGrid) return;

  const dotStep = Math.max(6, cellSize * 2);
  bgCtx.font = `600 ${dotStep}px "JetBrains Mono", "Fira Code", Consolas, monospace`;
  bgCtx.textAlign = "center";
  bgCtx.textBaseline = "middle";
  bgCtx.fillStyle = "rgba(255, 255, 255, 0.10)";

  const cols = Math.floor(stageW / dotStep);
  const rows = Math.floor(stageH / dotStep);
  for (let r = 0; r < rows; r++) {
    const py = r * dotStep + dotStep / 2;
    for (let c = 0; c < cols; c++) {
      bgCtx.fillText(".", c * dotStep + dotStep / 2, py);
    }
  }
}

function bakeStaticLayer() {
  staticCtx.clearRect(0, 0, stageW, stageH);
  staticCtx.font = getGlyphFont();
  staticCtx.textAlign = "center";
  staticCtx.textBaseline = "middle";

  const half = cellSize / 2;
  for (let i = 0; i < staticCells.length; i++) {
    const cell = staticCells[i];
    staticCtx.globalAlpha = cell.edgeAlpha;
    if (colorDepthFill) {
      staticCtx.fillStyle = cell.tint;
      staticCtx.fillRect(cell.homeX - half, cell.homeY - half, cellSize, cellSize);
    }
    staticCtx.fillStyle = cell.color;
    staticCtx.fillText(cell.char, cell.homeX, cell.homeY);
  }

  staticCtx.globalAlpha = 1;
  staticBaked = true;
}

// --- Portrait Cell Builder ---
function buildCellsFromPhoto(photo, mode = "assemble", preserveTime = false) {
  const prevAll = mode === "morph" ? staticCells.concat(hairCells) : [];
  const { el: source, w: srcW, h: srcH, maskCanvas, isPreTransparent } = photo;

  const totalCols = Math.floor(stageW / cellSize);
  const totalRows = Math.floor(stageH / cellSize);

  // Leave clean top breathing room for Instagram captions when in 9:16 Reel mode
  const maxH = Math.max(40, Math.floor(totalRows * (reelMode ? 0.76 : 0.88)));
  const maxW = Math.max(40, Math.floor(totalCols * (reelMode ? 0.92 : 0.86)));
  const aspect = srcW / srcH;

  let drawCols = maxW;
  let drawRows = Math.round(drawCols / aspect);
  if (drawRows > maxH) {
    drawRows = maxH;
    drawCols = Math.round(drawRows * aspect);
  }

  const startCol = Math.floor((totalCols - drawCols) / 2);
  // Shift portrait slightly lower in 9:16 Reel mode so top caption never overlaps face
  const startRow = reelMode
    ? Math.floor((totalRows - drawRows) * 0.62)
    : Math.floor((totalRows - drawRows) / 2);

  const offscreen = document.createElement("canvas");
  offscreen.width = drawCols;
  offscreen.height = drawRows;
  const offCtx = offscreen.getContext("2d");
  offCtx.imageSmoothingEnabled = true;
  offCtx.imageSmoothingQuality = "high";
  offCtx.drawImage(source, 0, 0, drawCols, drawRows);

  const { data } = offCtx.getImageData(0, 0, drawCols, drawRows);
  const total = drawCols * drawRows;
  const fgAlpha = new Float32Array(total);

  if (!removeBg) {
    for (let i = 0; i < total; i++) fgAlpha[i] = data[i * 4 + 3] >= 40 ? 1 : 0;
  } else if (maskCanvas) {
    const mOff = document.createElement("canvas");
    mOff.width = drawCols;
    mOff.height = drawRows;
    const mCtx = mOff.getContext("2d");
    mCtx.imageSmoothingEnabled = true;
    mCtx.imageSmoothingQuality = "high";
    mCtx.drawImage(maskCanvas, 0, 0, drawCols, drawRows);
    const mData = mCtx.getImageData(0, 0, drawCols, drawRows).data;

    let kept = 0;
    for (let i = 0; i < total; i++) {
      const combined = Math.min(data[i * 4 + 3] / 255, mData[i * 4 + 3] / 255);
      if (combined >= bgThreshold) {
        fgAlpha[i] = Math.min(1, (combined - bgThreshold) / 0.22 + 0.35);
        kept++;
      } else {
        fgAlpha[i] = 0;
      }
    }

    if (kept < total * 0.02) {
      const fb = detectFallbackBackgroundMask(data, drawCols, drawRows);
      for (let i = 0; i < total; i++) fgAlpha[i] = fb[i] ? 0 : 1;
    }
  } else if (isPreTransparent) {
    for (let i = 0; i < total; i++) {
      const a = data[i * 4 + 3] / 255;
      fgAlpha[i] = a >= 0.2 ? Math.min(1, a) : 0;
    }
  } else {
    const fb = detectFallbackBackgroundMask(data, drawCols, drawRows);
    for (let i = 0; i < total; i++) fgAlpha[i] = fb[i] ? 0 : 1;
  }

  const lumMap = new Float32Array(total);
  const fgLums = [];
  let minC = drawCols, maxC = 0, minR = drawRows, maxR = 0;

  for (let r = 0; r < drawRows; r++) {
    for (let c = 0; c < drawCols; c++) {
      const i = r * drawCols + c;
      const p = i * 4;
      const lum = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
      lumMap[i] = lum;
      if (fgAlpha[i] > 0) {
        fgLums.push(lum);
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
      }
    }
  }

  fgLums.sort((a, b) => a - b);
  const lowLum = fgLums.length ? fgLums[Math.floor(fgLums.length * 0.015)] : 0;
  const highLum = fgLums.length ? fgLums[Math.floor(fgLums.length * 0.985)] : 1;
  const lumSpan = Math.max(0.14, highLum - lowLum);

  const subjW = Math.max(10, maxC - minC);
  const subjH = Math.max(10, maxR - minR);
  const centerX = minC + subjW * 0.5;
  const centerY = minR + subjH * 0.42;
  const maxDist = Math.hypot(subjW * 0.55, subjH * 0.58) || 1;
  const crownRow = minR + subjH * 0.10;
  const colShift = Math.round(totalCols / 2 - (startCol + centerX));

  const textStream = getActiveTextStream();
  const useTextStream = glyphMode !== "ascii";

  const allNew = [];
  let seed = 1;
  let textCursor = 0;

  for (let r = 0; r < drawRows; r++) {
    for (let c = 0; c < drawCols; c++) {
      const idx = r * drawCols + c;
      const edgeAlpha = fgAlpha[idx];
      if (edgeAlpha <= 0) continue;

      const p = idx * 4;
      let rawR = data[p];
      let rawG = data[p + 1];
      let rawB = data[p + 2];

      let normLum = (lumMap[idx] - lowLum) / lumSpan;

      if (r > 0 && r < drawRows - 1 && c > 0 && c < drawCols - 1) {
        const top = idx - drawCols;
        const bot = idx + drawCols;
        const blurLum =
          (lumMap[idx] * 4 +
            (lumMap[idx - 1] + lumMap[idx + 1] + lumMap[top] + lumMap[bot]) * 2 +
            lumMap[top - 1] + lumMap[top + 1] + lumMap[bot - 1] + lumMap[bot + 1]) /
          16;
        normLum += ((lumMap[idx] - blurLum) / lumSpan) * 0.95;

        const avgR = (data[(idx - 1) * 4] + data[(idx + 1) * 4] + data[top * 4] + data[bot * 4]) * 0.25;
        const avgG = (data[(idx - 1) * 4 + 1] + data[(idx + 1) * 4 + 1] + data[top * 4 + 1] + data[bot * 4 + 1]) * 0.25;
        const avgB = (data[(idx - 1) * 4 + 2] + data[(idx + 1) * 4 + 2] + data[top * 4 + 2] + data[bot * 4 + 2]) * 0.25;

        rawR = Math.min(255, Math.max(0, rawR + (rawR - avgR) * 0.55));
        rawG = Math.min(255, Math.max(0, rawG + (rawG - avgG) * 0.55));
        rawB = Math.min(255, Math.max(0, rawB + (rawB - avgB) * 0.55));
      }

      normLum = Math.min(1, Math.max(0, normLum));
      const liftedLum = Math.pow(normLum, 0.86);

      let ch;
      if (useTextStream) {
        ch = textStream[textCursor % textStream.length];
        textCursor++;
        if (ch === " ") {
          ch = textStream[textCursor % textStream.length];
          textCursor++;
        }
      } else {
        const charIdx = Math.min(
          ASCII_RAMP.length - 1,
          Math.max(1, Math.floor(liftedLum * (ASCII_RAMP.length - 1)))
        );
        ch = ASCII_RAMP[charIdx];
      }

      const shadeGain = useTextStream ? 0.42 + 0.72 * liftedLum : 1.0;
      let cr = Math.min(255, Math.round((Math.pow(rawR / 255, 0.84) * 255 + 10) * shadeGain));
      let cg = Math.min(255, Math.round((Math.pow(rawG / 255, 0.84) * 255 + 8) * shadeGain));
      let cb = Math.min(255, Math.round((Math.pow(rawB / 255, 0.84) * 255 + 10) * shadeGain));
      [cr, cg, cb] = applyPalette(cr, cg, cb, liftedLum);

      const nx = (c - centerX) / (subjW * 0.30);
      const ny = (r - centerY) / (subjH * 0.32);
      const faceOval = nx * nx + ny * ny;

      const isHair = lumMap[idx] < 0.42 && faceOval > 1.04 && r < minR + subjH * 0.80;
      const rootPin = Math.pow(Math.max(0, (r - crownRow) / Math.max(1, subjH * 0.72)), 1.35);
      const edgeExposure = Math.min(1, Math.max(0, (faceOval - 1.04) * 0.9));
      const hairWeight = isHair ? rootPin * edgeExposure : 0;

      const strandId = Math.floor(c / 3);
      const strandPhase = Math.sin(strandId * 1.7) * Math.PI;

      const dx = c - centerX;
      const dy = r - centerY;
      const distNorm = Math.min(1.2, Math.hypot(dx, dy) / maxDist);
      const radialAngle = Math.atan2(dy, dx);

      const r1 = hash01(seed++);
      const r2 = hash01(seed++);
      const r3 = hash01(seed++);

      const spreadDist = (26 + r1 * 56) * (0.45 + distNorm * 0.85);
      const angleJitter = (r2 - 0.5) * 1.5;

      const homeX = (startCol + colShift + c) * cellSize + cellSize / 2;
      const homeY = (startRow + r) * cellSize + cellSize / 2;
      const colPhase = hash01(c * 13 + 7);

      allNew.push({
        homeX,
        homeY,
        offsetX: Math.cos(radialAngle + angleJitter) * spreadDist,
        offsetY: Math.sin(radialAngle + angleJitter) * spreadDist,
        rainDropY: 90 + colPhase * 180 + (r / drawRows) * 60,
        rainDelay: colPhase * 0.36 + (r / drawRows) * 0.24,
        swirlAngle: radialAngle,
        swirlDist: Math.hypot(homeX - stageW / 2, homeY - stageH * 0.52),
        fromX: homeX,
        fromY: homeY,
        arcX: (r1 - 0.5) * 70,
        arcY: (r2 - 0.5) * 55,
        fromR: cr,
        fromG: cg,
        fromB: cb,
        fromChar: ch,
        r: cr,
        g: cg,
        b: cb,
        color: `rgb(${cr},${cg},${cb})`,
        tint: `rgba(${cr},${cg},${cb},0.24)`,
        char: ch,
        row: r,
        edgeAlpha,
        distNorm,
        timingJitter: (r3 - 0.5) * 0.14,
        hairWeight,
        strandPhase,
      });
    }
  }

  if (mode === "morph" && prevAll.length > 0 && allNew.length > 0) {
    for (let i = 0; i < allNew.length; i++) {
      const prevIdx = Math.min(
        prevAll.length - 1,
        Math.floor((i / allNew.length) * prevAll.length)
      );
      const prev = prevAll[prevIdx];
      const curr = allNew[i];
      curr.fromX = prev.homeX;
      curr.fromY = prev.homeY;
      curr.fromR = prev.r;
      curr.fromG = prev.g;
      curr.fromB = prev.b;
      curr.fromChar = prev.char;
    }
  }

  const nextStatic = [];
  const nextHair = [];
  for (let i = 0; i < allNew.length; i++) {
    if (allNew[i].hairWeight > 0) nextHair.push(allNew[i]);
    else nextStatic.push(allNew[i]);
  }

  staticCells = nextStatic;
  hairCells = nextHair;
  staticBaked = false;
  updateDockVisibility();

  if (!preserveTime) {
    animMode = mode === "morph" && prevAll.length > 0 ? "morph" : "assemble";
    activeIntroDuration = 0;
    startTime = performance.now();
    lastAutoMorphTime = startTime;
    if (animMode === "morph") {
      impactTime = startTime;
    }
  }
}

// --- Instagram Intro Scenes & On-Video Captions ---
function drawWrappedCaption(text, centerY, alpha, style = "pill") {
  if (!showCaptions || !text || !text.trim() || alpha <= 0.01) return;
  const maxTextW = stageW * 0.82;
  const fontSize = Math.max(15, Math.round(stageW * 0.036));
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha));
  ctx.font = `600 ${fontSize}px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Word wrap
  const words = text.trim().split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxTextW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const lineH = fontSize * 1.38;
  const totalH = lines.length * lineH;
  const startY = centerY - totalH / 2 + lineH / 2;

  if (style === "pill") {
    let maxLineW = 0;
    lines.forEach((l) => {
      maxLineW = Math.max(maxLineW, ctx.measureText(l).width);
    });
    const padX = 18;
    const padY = 10;
    const boxW = maxLineW + padX * 2;
    const boxH = totalH + padY * 2;
    const bx = stageW / 2 - boxW / 2;
    const by = centerY - boxH / 2;

    ctx.fillStyle = "rgba(8, 8, 14, 0.72)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();
  }

  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], stageW / 2, startY + i * lineH);
  }
  ctx.restore();
}

function drawWatermark() {
  if (!handleText || !handleText.trim()) return;
  ctx.save();
  ctx.font = `600 ${Math.max(11, Math.round(stageW * 0.024))}px "JetBrains Mono", Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
  const y = reelMode ? stageH * 0.89 : stageH - 28;
  ctx.fillText(handleText.trim(), stageW / 2, y);
  ctx.restore();
}

function drawIntroScene(introElapsed, duration) {
  const progress = Math.min(1, Math.max(0, introElapsed / duration));

  // Background matrix + subtle anticipation zoom right before the beat drop
  const preDropZoom = progress > 0.86 ? 1 + Math.pow((progress - 0.86) / 0.14, 2) * 0.09 : 1;

  ctx.save();
  ctx.translate(stageW / 2, stageH / 2);
  ctx.scale(preDropZoom, preDropZoom);
  ctx.translate(-stageW / 2, -stageH / 2);

  if (introStyle === "terminal") {
    // Minimal Terminal Boot Intro
    const cardW = Math.min(stageW * 0.88, 470);
    const cardH = Math.min(stageH * 0.36, 310);
    const x = (stageW - cardW) / 2;
    const y = stageH * 0.52 - cardH / 2;

    ctx.fillStyle = "rgba(10, 12, 18, 0.92)";
    ctx.strokeStyle = "rgba(129, 140, 248, 0.32)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.fill();
    ctx.stroke();

    const fontSize = Math.max(11, Math.round(cardW * 0.028));
    ctx.font = `600 ${fontSize}px "JetBrains Mono", Consolas, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    const totalChars = TERMINAL_BOOT_LINES.reduce((acc, s) => acc + s.length, 0);
    let charsLeft = Math.floor(totalChars * Math.min(1, progress * 1.18));
    let curY = y + 26;
    const lineH = fontSize * 1.85;

    for (let i = 0; i < TERMINAL_BOOT_LINES.length; i++) {
      if (charsLeft <= 0) break;
      const full = TERMINAL_BOOT_LINES[i];
      const slice = full.slice(0, charsLeft);
      charsLeft -= full.length;

      ctx.fillStyle = slice.startsWith("[ok]") ? "#4ade80" : slice.startsWith(">") ? "#a5b4fc" : "#e4e4e7";
      ctx.fillText(slice, x + 20, curY);
      if (charsLeft <= 0 && Math.floor(introElapsed * 6) % 2 === 0) {
        const w = ctx.measureText(slice).width;
        ctx.fillStyle = "#818cf8";
        ctx.fillRect(x + 22 + w, curY, fontSize * 0.55, fontSize * 1.05);
      }
      curY += lineH;
    }
  } else {
    // Viral 2AM VS Code Dark Editor Intro
    const cardW = Math.min(stageW * 0.9, 486);
    const cardH = Math.min(stageH * 0.44, 390);
    const x = (stageW - cardW) / 2;
    const y = stageH * 0.54 - cardH / 2;

    // Soft ambient code glow behind editor
    const glow = ctx.createRadialGradient(stageW / 2, stageH * 0.54, 10, stageW / 2, stageH * 0.54, cardW * 0.72);
    glow.addColorStop(0, "rgba(99, 102, 241, 0.22)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, stageW, stageH);

    // Editor frame
    ctx.fillStyle = "rgba(13, 15, 23, 0.95)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.fill();
    ctx.stroke();

    // Title bar + macOS traffic lights + tab label
    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, 34, [14, 14, 0, 0]);
    ctx.fill();

    const dots = ["#ef4444", "#f59e0b", "#22c55e"];
    dots.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x + 18 + i * 15, y + 17, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = "#94a3b8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("animated-ascii.jsx — VS Code", x + cardW / 2, y + 17);

    // Syntax-highlighted typing animation
    const codeFont = Math.max(10.5, Math.round(cardW * 0.026));
    ctx.font = `500 ${codeFont}px "JetBrains Mono", Consolas, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    const totalChars = INTRO_CODE_LINES.reduce(
      (sum, tokens) => sum + tokens.reduce((s, tk) => s + tk.t.length, 0) + 1,
      0
    );
    let charsLeft = Math.floor(totalChars * Math.min(1, progress * 1.15));
    const lineH = codeFont * 1.72;
    let curY = y + 48;

    for (let li = 0; li < INTRO_CODE_LINES.length; li++) {
      if (charsLeft <= 0) break;
      const tokens = INTRO_CODE_LINES[li];

      // Line number
      ctx.fillStyle = "#475569";
      ctx.fillText(String(li + 1).padStart(2, " "), x + 14, curY);

      let curX = x + 42;
      for (let ti = 0; ti < tokens.length; ti++) {
        if (charsLeft <= 0) break;
        const tok = tokens[ti];
        const part = tok.t.slice(0, charsLeft);
        charsLeft -= tok.t.length;
        ctx.fillStyle = tok.c;
        ctx.fillText(part, curX, curY);
        curX += ctx.measureText(part).width;
      }
      charsLeft -= 1;

      // Blinking caret at active typing head
      if (charsLeft <= 0 && Math.floor(introElapsed * 7) % 2 === 0) {
        ctx.fillStyle = "#818cf8";
        ctx.fillRect(curX + 2, curY, 2.2, codeFont * 1.15);
      }
      curY += lineH;
    }
  }

  ctx.restore();

  // Hook caption positioned safely inside Instagram's top safe zone
  const hookFadeIn = Math.min(1, introElapsed / 0.35);
  const hookFadeOut = progress > 0.9 ? Math.max(0, 1 - (progress - 0.9) / 0.1) : 1;
  drawWrappedCaption(hookText, stageH * 0.16, hookFadeIn * hookFadeOut, "pill");

  // Brief anticipation glitch right before the drop
  if (cutFx === "glitch" && progress > 0.92) {
    const gAmt = (progress - 0.92) / 0.08;
    ctx.fillStyle = `rgba(255, 255, 255, ${(gAmt * 0.35).toFixed(3)})`;
    ctx.fillRect(0, 0, stageW, stageH);
  }
}

// --- Impact Cut FX (Beat-Drop Flash, Glitch Slices, Zoom Punch) ---
function getCameraScale(portraitElapsed, impactAge) {
  let scale = 1;
  if (cameraPushEnabled && !webcamActive) {
    // Subtle slow cinematic push-in across the reveal & hold
    const pushT = Math.min(1, Math.max(0, portraitElapsed / (transitionDuration + holdDuration + 1.5)));
    scale *= 0.955 + 0.085 * easeOutCubic(pushT);
  }
  if ((cutFx === "zoom" || cutFx === "glitch") && impactAge >= 0 && impactAge < 0.42) {
    const t = impactAge / 0.42;
    const punch = Math.sin(t * Math.PI) * (cutFx === "zoom" ? 0.11 : 0.055);
    scale *= 1 + punch * (1 - t);
  }
  return scale;
}

function drawImpactOverlay(impactAge) {
  if (cutFx === "clean" || impactAge < 0 || impactAge > 0.45) return;
  const t = impactAge / 0.45;

  if (cutFx === "flash" || cutFx === "zoom" || cutFx === "glitch") {
    const peak = cutFx === "flash" ? 0.82 : cutFx === "glitch" ? 0.48 : 0.34;
    const flashAlpha = Math.pow(1 - t, 2.2) * peak;
    if (flashAlpha > 0.005) {
      ctx.fillStyle = `rgba(245, 248, 255, ${flashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, stageW, stageH);
    }
  }

  if (cutFx === "glitch" && t < 0.65) {
    const intensity = 1 - t / 0.65;
    const sliceCount = 8;
    ctx.save();
    for (let i = 0; i < sliceCount; i++) {
      const sy = hash01(i * 19 + Math.floor(impactAge * 60)) * stageH;
      const sh = 6 + hash01(i * 31) * 28;
      const shift = (hash01(i * 47 + Math.floor(impactAge * 45)) - 0.5) * 44 * intensity;
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(56, 189, 248, ${(0.22 * intensity).toFixed(3)})`
          : `rgba(244, 114, 182, ${(0.22 * intensity).toFixed(3)})`;
      ctx.fillRect(Math.max(0, shift), sy, stageW, sh);
    }
    ctx.restore();
  }
}

// --- Photo Queue Management ---
function renderPhotoQueue() {
  photoQueueEl.innerHTML = "";
  photos.forEach((p, idx) => {
    const div = document.createElement("div");
    div.className = "thumb-item" + (idx === activePhotoIdx ? " active" : "");
    div.title = `Click to morph to Photo ${idx + 1}`;

    const img = document.createElement("img");
    img.src = p.thumbUrl;
    div.appendChild(img);

    const del = document.createElement("button");
    del.className = "thumb-del";
    del.type = "button";
    del.textContent = "×";
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      removePhotoAt(idx);
    });
    div.appendChild(del);

    div.addEventListener("click", () => {
      stopWebcam(false);
      selectPhoto(idx, "morph");
    });
    photoQueueEl.appendChild(div);
  });
  updateDockVisibility();
}

function selectPhoto(idx, mode = "morph") {
  if (idx < 0 || idx >= photos.length) return;
  activePhotoIdx = idx;
  renderPhotoQueue();
  buildCellsFromPhoto(photos[activePhotoIdx], mode, false);
}

function removePhotoAt(idx) {
  photos.splice(idx, 1);
  if (photos.length === 0) {
    activePhotoIdx = -1;
    staticCells = [];
    hairCells = [];
    staticBaked = false;
    renderPhotoQueue();
    return;
  }
  activePhotoIdx = Math.min(activePhotoIdx, photos.length - 1);
  renderPhotoQueue();
  buildCellsFromPhoto(photos[activePhotoIdx], "assemble", false);
}

function makeThumbDataUrl(source, w, h) {
  const c = document.createElement("canvas");
  const scale = Math.min(1, 120 / Math.max(w, h));
  c.width = Math.max(24, Math.round(w * scale));
  c.height = Math.max(24, Math.round(h * scale));
  c.getContext("2d").drawImage(source, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75);
}

async function addImageFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => f && f.type.startsWith("image/"));
  if (files.length === 0) return;

  stopWebcam(false);
  landing.classList.add("hidden");
  showToast(
    files.length > 1
      ? `Processing ${files.length} portraits with AI cutout...`
      : "Removing background...",
    true
  );

  for (const file of files) {
    await new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = async () => {
        const preTransparent = hasExistingTransparency(img);
        const maskCanvas = preTransparent ? null : await computeAiMask(img, img.width, img.height);
        const thumbUrl = makeThumbDataUrl(img, img.width, img.height);

        photos.push({
          id: Date.now() + Math.random(),
          thumbUrl,
          el: img,
          w: img.width,
          h: img.height,
          maskCanvas,
          isPreTransparent: preTransparent,
        });

        URL.revokeObjectURL(url);
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      img.src = url;
    });
  }

  hideToast();
  if (photos.length > 0) {
    const hadPrevious = activePhotoIdx >= 0;
    selectPhoto(photos.length - 1, hadPrevious ? "morph" : "assemble");
    showToast(
      photos.length > 1
        ? `${photos.length} photos loaded — tap Preview Reel or Export Reel`
        : "Portrait ready — tap Preview Reel or Export Reel"
    );
  } else {
    updateDockVisibility();
  }
}

function loadDemoPortrait() {
  stopWebcam(false);
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 600;
  const g = c.getContext("2d");

  g.fillStyle = "#1f2937";
  g.beginPath();
  g.ellipse(240, 276, 148, 192, 0, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#3b82f6";
  g.beginPath();
  g.ellipse(240, 570, 184, 130, 0, Math.PI, Math.PI * 2);
  g.fill();

  g.fillStyle = "#d99b78";
  g.fillRect(204, 370, 72, 90);

  const faceGrad = g.createRadialGradient(224, 256, 24, 240, 276, 124);
  faceGrad.addColorStop(0, "#fbd3b6");
  faceGrad.addColorStop(1, "#c98560");
  g.fillStyle = faceGrad;
  g.beginPath();
  g.ellipse(240, 276, 96, 124, 0, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#111827";
  g.fillRect(184, 236, 40, 8);
  g.fillRect(256, 236, 40, 8);
  g.beginPath();
  g.arc(204, 260, 10, 0, Math.PI * 2);
  g.arc(276, 260, 10, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = "#9a5b3c";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(240, 260);
  g.lineTo(232, 304);
  g.lineTo(248, 304);
  g.stroke();

  g.fillStyle = "#b95c5c";
  g.beginPath();
  g.ellipse(240, 336, 28, 10, 0, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#18202c";
  g.beginPath();
  g.arc(240, 224, 108, Math.PI, Math.PI * 2);
  g.fill();
  g.fillRect(124, 220, 36, 230);
  g.fillRect(320, 220, 36, 230);

  photos.push({
    id: Date.now(),
    thumbUrl: makeThumbDataUrl(c, c.width, c.height),
    el: c,
    w: c.width,
    h: c.height,
    maskCanvas: null,
    isPreTransparent: true,
  });

  const hadPrev = activePhotoIdx >= 0;
  selectPhoto(photos.length - 1, hadPrev ? "morph" : "assemble");
  showToast("Tap Preview Reel to see the full Instagram transition");
}

// --- Audio & Beat Engine ---
function ensureAudioGraph() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    audioCtx = new AC();
    audioSourceNode = audioCtx.createMediaElementSource(audioEl);
    audioAnalyser = audioCtx.createAnalyser();
    audioAnalyser.fftSize = 256;
    audioAnalyser.smoothingTimeConstant = 0.78;
    audioFreqData = new Uint8Array(audioAnalyser.frequencyBinCount);
    audioDestNode = audioCtx.createMediaStreamDestination();

    audioSourceNode.connect(audioAnalyser);
    audioAnalyser.connect(audioCtx.destination);
    audioSourceNode.connect(audioDestNode);
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return true;
}

function loadAudioFile(file) {
  if (!file) return;
  if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
  audioObjectUrl = URL.createObjectURL(file);
  audioEl.src = audioObjectUrl;
  audioLoaded = true;
  audioStartOffset = 0;

  audioNameEl.textContent = `Track: ${file.name}`;
  audioPlayBtn.disabled = false;
  audioClearBtn.classList.remove("hidden");

  audioEl.onloadedmetadata = () => {
    const dur = Math.max(1, Math.floor(audioEl.duration || 60));
    slAudioStart.max = Math.max(0, dur - 2);
    slAudioStart.value = 0;
    slAudioStart.disabled = false;
    valAudioStart.textContent = "0.0s";
  };

  showToast("Audio loaded — synced into Preview & Export Reel");
}

function clearAudio() {
  audioEl.pause();
  audioEl.removeAttribute("src");
  audioEl.load();
  if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
  audioObjectUrl = null;
  audioLoaded = false;
  audioStartOffset = 0;
  currentBass = 0;
  audioNameEl.textContent = "No track loaded (MP3, WAV, M4A). Audio is baked directly into exported Reels.";
  audioPlayBtn.disabled = true;
  audioPlayBtn.textContent = "Play / Pause";
  slAudioStart.disabled = true;
  slAudioStart.value = 0;
  valAudioStart.textContent = "0.0s";
  audioClearBtn.classList.add("hidden");
}

function updateAudioAnalysis(now) {
  if (!audioLoaded || audioEl.paused || !audioAnalyser || !audioFreqData) {
    currentBass *= 0.9;
    return;
  }
  audioAnalyser.getByteFrequencyData(audioFreqData);
  let sum = 0;
  const bins = 10;
  for (let i = 0; i < bins; i++) sum += audioFreqData[i];
  const bass = sum / (bins * 255);
  currentBass = currentBass * 0.55 + bass * 0.45;

  if (beatMorphEnabled && !webcamActive && bass > 0.78 && now - lastBeatTrigger > 1900) {
    lastBeatTrigger = now;
    if (photos.length > 1) {
      selectPhoto((activePhotoIdx + 1) % photos.length, "morph");
    } else if (activePhotoIdx >= 0) {
      replayPortraitOnly();
    }
  }
}

// --- Live Webcam ASCII Mirror ---
async function startWebcam() {
  if (webcamActive) {
    stopWebcam(true);
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast("Webcam is not supported in this browser");
    return;
  }

  try {
    showToast("Starting camera...", true);
    webcamStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false,
    });
    webcamVideo = document.createElement("video");
    webcamVideo.srcObject = webcamStream;
    webcamVideo.playsInline = true;
    webcamVideo.muted = true;
    await webcamVideo.play();

    webcamActive = true;
    webcamMaskCanvas = null;
    webcamSegBusy = false;
    webcamBtn.textContent = "Stop Live Webcam";
    webcamBtn.classList.add("danger");
    hideToast();
    updateDockVisibility();
    showToast("Live Webcam ASCII active");
  } catch (err) {
    hideToast();
    showToast("Camera permission denied or unavailable");
  }
}

function stopWebcam(notify = false) {
  if (!webcamActive) return;
  webcamActive = false;
  if (webcamStream) {
    webcamStream.getTracks().forEach((t) => t.stop());
    webcamStream = null;
  }
  webcamVideo = null;
  webcamMaskCanvas = null;
  webcamSegBusy = false;
  webcamBtn.textContent = "Start Live Webcam ASCII";
  webcamBtn.classList.remove("danger");
  updateDockVisibility();
  if (notify) showToast("Webcam stopped");
}

function renderWebcamFrame(now) {
  if (!webcamVideo || webcamVideo.readyState < 2) return;

  if (webcamBgEnabled && !webcamSegBusy && now - lastWebcamSegAt > 80) {
    const seg = initSegmenter();
    if (seg) {
      webcamSegBusy = true;
      lastWebcamSegAt = now;
      seg.send({ image: webcamVideo }).catch(() => {
        webcamSegBusy = false;
      });
    }
  }

  const camCell = Math.max(5, cellSize + 2);
  const totalCols = Math.floor(stageW / camCell);
  const totalRows = Math.floor(stageH / camCell);
  const aspect = (webcamVideo.videoWidth || 640) / (webcamVideo.videoHeight || 480);

  let drawCols = Math.floor(totalCols * 0.9);
  let drawRows = Math.round(drawCols / aspect);
  if (drawRows > Math.floor(totalRows * 0.85)) {
    drawRows = Math.floor(totalRows * 0.85);
    drawCols = Math.round(drawRows * aspect);
  }

  const startX = Math.floor((stageW - drawCols * camCell) / 2);
  const startY = Math.floor((stageH - drawRows * camCell) / 2);

  webcamOffscreen.width = drawCols;
  webcamOffscreen.height = drawRows;

  webcamOffCtx.save();
  webcamOffCtx.translate(drawCols, 0);
  webcamOffCtx.scale(-1, 1);
  webcamOffCtx.drawImage(webcamVideo, 0, 0, drawCols, drawRows);
  webcamOffCtx.restore();

  const imgData = webcamOffCtx.getImageData(0, 0, drawCols, drawRows).data;

  let maskData = null;
  if (webcamBgEnabled && webcamMaskCanvas) {
    const mCanvas = document.createElement("canvas");
    mCanvas.width = drawCols;
    mCanvas.height = drawRows;
    const mCtx = mCanvas.getContext("2d");
    mCtx.translate(drawCols, 0);
    mCtx.scale(-1, 1);
    mCtx.drawImage(webcamMaskCanvas, 0, 0, drawCols, drawRows);
    maskData = mCtx.getImageData(0, 0, drawCols, drawRows).data;
  }

  ctx.font = getGlyphFont(camCell);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const textStream = getActiveTextStream();
  const useTextStream = glyphMode !== "ascii";
  let textCursor = 0;

  for (let r = 0; r < drawRows; r++) {
    const py = startY + r * camCell + camCell / 2;
    for (let c = 0; c < drawCols; c++) {
      const idx = r * drawCols + c;
      if (maskData && maskData[idx * 4 + 3] / 255 < bgThreshold) continue;

      const p = idx * 4;
      const lum = (0.299 * imgData[p] + 0.587 * imgData[p + 1] + 0.114 * imgData[p + 2]) / 255;
      const lifted = Math.pow(lum, 0.85);

      let ch;
      if (useTextStream) {
        ch = textStream[textCursor % textStream.length];
        textCursor++;
      } else {
        const ci = Math.min(ASCII_RAMP.length - 1, Math.max(1, Math.floor(lifted * (ASCII_RAMP.length - 1))));
        ch = ASCII_RAMP[ci];
      }

      const [cr, cg, cb] = applyPalette(
        Math.min(255, Math.round(imgData[p] * 1.15 + 10)),
        Math.min(255, Math.round(imgData[p + 1] * 1.15 + 8)),
        Math.min(255, Math.round(imgData[p + 2] * 1.15 + 10)),
        lifted
      );

      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillText(ch, startX + c * camCell + camCell / 2, py);
    }
  }
}

// --- Post-Processing & Sparks ---
function drawSparks(now) {
  if (!sparksEnabled) return;
  const pulse = beatPulseEnabled ? 1 + currentBass * 1.4 : 1;
  ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i < sparks.length; i++) {
    const s = sparks[i];
    s.x += s.vx;
    s.y += s.vy * pulse;
    if (s.y < -10) {
      s.y = stageH + 10;
      s.x = Math.random() * stageW;
    }
    if (s.x < -10) s.x = stageW + 10;
    if (s.x > stageW + 10) s.x = -10;

    const flicker = 0.65 + 0.35 * Math.sin(now * 0.002 + s.phase);
    ctx.fillStyle = `rgba(180, 195, 255, ${(s.alpha * flicker * pulse).toFixed(3)})`;
    ctx.fillText(s.ch, s.x, s.y);
  }
}

function drawCrtOverlay() {
  if (!crtEnabled) return;
  ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
  for (let y = 0; y < stageH; y += 3) {
    ctx.fillRect(0, y, stageW, 1);
  }
  const grad = ctx.createRadialGradient(
    stageW / 2,
    stageH / 2,
    Math.min(stageW, stageH) * 0.28,
    stageW / 2,
    stageH / 2,
    Math.max(stageW, stageH) * 0.72
  );
  grad.addColorStop(0, "rgba(0, 0, 0, 0)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0.48)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, stageW, stageH);
}

function drawBeatGlow() {
  if (!beatPulseEnabled || currentBass < 0.06) return;
  const alpha = Math.min(0.22, currentBass * 0.22);
  const grad = ctx.createRadialGradient(
    stageW / 2,
    stageH * 0.52,
    10,
    stageW / 2,
    stageH * 0.52,
    Math.max(stageW, stageH) * 0.52
  );
  const tint =
    palette === "matrix"
      ? `rgba(34, 197, 94, ${alpha})`
      : palette === "cyber"
      ? `rgba(236, 72, 153, ${alpha})`
      : palette === "gold"
      ? `rgba(245, 158, 11, ${alpha})`
      : `rgba(129, 140, 248, ${alpha})`;
  grad.addColorStop(0, tint);
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, stageW, stageH);
}

// --- Localized 60 FPS Ripple Physics ---
const RIPPLE_RADIUS = 86;
const RIPPLE_FORCE = 16;

function applyRipple(x, y, px, py) {
  if (!mouseRippleEnabled || !pointer.active) return [x, y];
  const dx = x - (pointer.x - px);
  const dy = y - (pointer.y - py);
  const distSq = dx * dx + dy * dy;
  if (distSq >= RIPPLE_RADIUS * RIPPLE_RADIUS || distSq < 0.001) return [x, y];
  const dist = Math.sqrt(distSq);
  const force = Math.pow(1 - dist / RIPPLE_RADIUS, 2) * RIPPLE_FORCE;
  return [x + (dx / dist) * force, y + (dy / dist) * force];
}

// --- Portrait Transition Renderer ---
function drawTransitionList(list, elapsed, maxSway, px, py) {
  const half = cellSize / 2;
  const cx = stageW / 2;
  const cy = stageH * 0.52;

  for (let i = 0; i < list.length; i++) {
    const cell = list[i];

    if (animMode === "morph") {
      const delay = Math.max(0, cell.distNorm * (transitionDuration * 0.25) + cell.timingJitter);
      const rawT = (elapsed - delay) / (transitionDuration * 0.72);
      const t = Math.min(1, Math.max(0, rawT));
      const eased = easeInOutCubic(t);
      const arc = Math.sin(t * Math.PI);

      let x = cell.fromX + (cell.homeX - cell.fromX) * eased + cell.arcX * arc + px;
      let y = cell.fromY + (cell.homeY - cell.fromY) * eased + cell.arcY * arc + py;

      if (cell.hairWeight > 0 && hairBreezeStrength > 0) {
        const breeze = Math.sin(cell.row * 0.045 - elapsed * 2.1 + cell.strandPhase);
        x += breeze * maxSway * cell.hairWeight * eased;
      }

      const rr = Math.round(cell.fromR + (cell.r - cell.fromR) * eased);
      const gg = Math.round(cell.fromG + (cell.g - cell.fromG) * eased);
      const bb = Math.round(cell.fromB + (cell.b - cell.fromB) * eased);
      const ch = eased < 0.48 ? cell.fromChar : cell.char;

      ctx.globalAlpha = cell.edgeAlpha;
      if (colorDepthFill && t > 0.65) {
        ctx.fillStyle = `rgba(${rr},${gg},${bb},0.24)`;
        ctx.fillRect(x - half, y - half, cellSize, cellSize);
      }
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillText(ch, x, y);
      continue;
    }

    let delay, rawT, t, eased, x, y, alpha;

    if (revealStyle === "rain") {
      delay = cell.rainDelay * transitionDuration;
      rawT = (elapsed - delay) / (transitionDuration * 0.55);
      if (rawT <= 0) continue;
      t = Math.min(1, rawT);
      eased = easeOutCubic(t);
      x = cell.homeX + px;
      y = cell.homeY - cell.rainDropY * (1 - eased) + py;
      alpha = Math.min(1, t * 1.45);
    } else if (revealStyle === "shockwave") {
      delay = cell.distNorm * (transitionDuration * 0.62);
      rawT = (elapsed - delay) / (transitionDuration * 0.36);
      if (rawT <= 0) continue;
      t = Math.min(1, rawT);
      eased = easeOutCubic(t);
      x = cell.homeX + px;
      y = cell.homeY + py;
      alpha = eased;
    } else if (revealStyle === "vortex") {
      delay = Math.max(0, cell.distNorm * (transitionDuration * 0.35) + cell.timingJitter);
      rawT = (elapsed - delay) / (transitionDuration * 0.64);
      if (rawT <= 0) continue;
      t = Math.min(1, rawT);
      eased = easeOutQuart(t);
      const rem = 1 - eased;
      const angle = cell.swirlAngle + rem * 2.2;
      const dist = cell.swirlDist * (1 + rem * 0.45);
      x = cx + Math.cos(angle) * dist + px;
      y = cy + Math.sin(angle) * dist + py;
      alpha = Math.min(1, t * 1.4);
    } else {
      delay = Math.max(0, cell.distNorm * (transitionDuration * 0.48) + cell.timingJitter);
      rawT = (elapsed - delay) / (transitionDuration * 0.56);
      if (rawT <= 0) continue;
      t = Math.min(1, rawT);
      eased = easeOutQuart(t);
      const rem = 1 - eased;
      x = cell.homeX + cell.offsetX * rem + px;
      y = cell.homeY + cell.offsetY * rem + py;
      alpha = Math.min(1, t * 1.35);
    }

    if (cell.hairWeight > 0 && hairBreezeStrength > 0) {
      const breeze = Math.sin(cell.row * 0.045 - elapsed * 2.1 + cell.strandPhase);
      x += breeze * maxSway * cell.hairWeight * eased;
    }

    ctx.globalAlpha = alpha * cell.edgeAlpha;
    if (colorDepthFill && t > 0.72) {
      ctx.fillStyle = cell.tint;
      ctx.fillRect(x - half, y - half, cellSize, cellSize);
    }
    ctx.fillStyle = cell.color;
    ctx.fillText(cell.char, x, y);
  }
}

// --- Main 60 FPS Render Loop ---
function render(now) {
  updateAudioAnalysis(now);

  if (parallaxEnabled && !webcamActive) {
    if (!pointer.active) {
      parallax.targetX = Math.sin(now * 0.00055) * 4.5;
      parallax.targetY = Math.cos(now * 0.00042) * 3.0;
    }
    parallax.curX += (parallax.targetX - parallax.curX) * 0.07;
    parallax.curY += (parallax.targetY - parallax.curY) * 0.07;
  } else {
    parallax.curX *= 0.85;
    parallax.curY *= 0.85;
  }

  const px = parallax.curX;
  const py = parallax.curY;

  // 1. Background dot grid + beat glow + sparks
  ctx.fillStyle = "#08080c";
  ctx.fillRect(0, 0, stageW, stageH);
  ctx.drawImage(bgCanvas, -px * 0.35, -py * 0.35, stageW, stageH);
  drawBeatGlow();
  drawSparks(now);

  if (webcamActive) {
    renderWebcamFrame(now);
    drawWatermark();
    drawCrtOverlay();
    requestAnimationFrame(render);
    return;
  }

  if (activePhotoIdx < 0) {
    drawCrtOverlay();
    requestAnimationFrame(render);
    return;
  }

  const seqElapsed = (now - startTime) / 1000;

  // Pre-roll window (before frame 0 of recording): hold clean dot grid
  if (seqElapsed < 0) {
    drawCrtOverlay();
    requestAnimationFrame(render);
    return;
  }

  // Stage 1: Optional Code / Terminal Intro Scene
  if (activeIntroDuration > 0 && seqElapsed < activeIntroDuration) {
    drawIntroScene(seqElapsed, activeIntroDuration);
    drawWatermark();
    drawCrtOverlay();
    requestAnimationFrame(render);
    return;
  }

  // Stage 2: Portrait Reveal / Morph + Camera Push-In + Cut Transition FX
  const portraitElapsed = seqElapsed - activeIntroDuration;
  const dropTimestamp = startTime + activeIntroDuration * 1000;
  const effectiveImpactTime = Math.max(impactTime, activeIntroDuration > 0 ? dropTimestamp : -99999);
  const impactAge = (now - effectiveImpactTime) / 1000;

  const camScale = getCameraScale(portraitElapsed, impactAge);
  const maxSway = cellSize * 0.55 * hairBreezeStrength * (beatPulseEnabled ? 1 + currentBass * 0.35 : 1);
  const isSettled = portraitElapsed >= transitionDuration + 0.25;

  if (
    autoMorph &&
    photos.length > 1 &&
    isSettled &&
    (!mediaRecorder || mediaRecorder.state !== "recording") &&
    now - lastAutoMorphTime > 4500
  ) {
    selectPhoto((activePhotoIdx + 1) % photos.length, "morph");
  }

  const rippleActive =
    mouseRippleEnabled &&
    pointer.active &&
    now - pointer.lastMove < 1800 &&
    (!mediaRecorder || mediaRecorder.state !== "recording");

  ctx.save();
  if (Math.abs(camScale - 1) > 0.0005) {
    ctx.translate(stageW / 2, stageH * 0.52);
    ctx.scale(camScale, camScale);
    ctx.translate(-stageW / 2, -stageH * 0.52);
  }

  if (!isSettled) {
    ctx.font = getGlyphFont();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    drawTransitionList(staticCells, portraitElapsed, maxSway, px, py);
    drawTransitionList(hairCells, portraitElapsed, maxSway, px, py);
    ctx.globalAlpha = 1;
  } else {
    if (!staticBaked) bakeStaticLayer();
    ctx.drawImage(staticCanvas, px, py, stageW, stageH);

    if (rippleActive) {
      const clearR = RIPPLE_RADIUS + RIPPLE_FORCE + cellSize * 2;
      const localX = pointer.x - px;
      const localY = pointer.y - py;
      const half = cellSize / 2;

      ctx.save();
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, clearR, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = "#08080c";
      ctx.fillRect(pointer.x - clearR, pointer.y - clearR, clearR * 2, clearR * 2);
      ctx.drawImage(bgCanvas, -px * 0.35, -py * 0.35, stageW, stageH);
      drawBeatGlow();

      ctx.font = getGlyphFont();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let i = 0; i < staticCells.length; i++) {
        const cell = staticCells[i];
        const dx = cell.homeX - localX;
        const dy = cell.homeY - localY;
        if (dx * dx + dy * dy > clearR * clearR) continue;

        const [rx, ry] = applyRipple(cell.homeX, cell.homeY, px, py);
        ctx.globalAlpha = cell.edgeAlpha;
        if (colorDepthFill) {
          ctx.fillStyle = cell.tint;
          ctx.fillRect(rx + px - half, ry + py - half, cellSize, cellSize);
        }
        ctx.fillStyle = cell.color;
        ctx.fillText(cell.char, rx + px, ry + py);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    if (hairCells.length > 0) {
      ctx.font = getGlyphFont();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const half = cellSize / 2;

      for (let i = 0; i < hairCells.length; i++) {
        const cell = hairCells[i];
        const breeze =
          hairBreezeStrength > 0
            ? Math.sin(cell.row * 0.045 - portraitElapsed * 2.1 + cell.strandPhase) * maxSway * cell.hairWeight
            : 0;
        let x = cell.homeX + breeze;
        let y = cell.homeY;
        if (rippleActive) [x, y] = applyRipple(x, y, px, py);

        ctx.globalAlpha = cell.edgeAlpha;
        if (colorDepthFill) {
          ctx.fillStyle = cell.tint;
          ctx.fillRect(x + px - half, y + py - half, cellSize, cellSize);
        }
        ctx.fillStyle = cell.color;
        ctx.fillText(cell.char, x + px, y + py);
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();

  // On-Video Reveal Caption (appears cleanly right after the drop)
  if (portraitElapsed > 0.15) {
    const capAlpha = Math.min(1, (portraitElapsed - 0.15) / 0.45);
    drawWrappedCaption(revealText, stageH * 0.145, capAlpha, "pill");
  }

  drawWatermark();
  drawImpactOverlay(impactAge);
  drawCrtOverlay();
  requestAnimationFrame(render);
}

// --- Full Reel Director (Preview & Auto-Export) ---
function scheduleReelSequence(isRecording, autoStop) {
  clearSequenceTimers();
  if (webcamActive) return;

  const useIntro = introStyle !== "none";
  const introDur = useIntro ? introSeconds : 0;
  const preroll = isRecording ? RECORD_PREROLL_MS : 0;

  if (photos.length > 1) {
    activePhotoIdx = 0;
    renderPhotoQueue();
    buildCellsFromPhoto(photos[0], "assemble", true);
  }

  animMode = "assemble";
  staticBaked = false;
  activeIntroDuration = introDur;
  startTime = performance.now() + preroll;
  impactTime = useIntro ? startTime + introDur * 1000 : startTime;
  lastAutoMorphTime = startTime;

  if (isRecording) {
    ctx.fillStyle = "#08080c";
    ctx.fillRect(0, 0, stageW, stageH);
    ctx.drawImage(bgCanvas, 0, 0, stageW, stageH);
  }

  // Play audio synchronized with Preview or Recording
  if (audioLoaded && ensureAudioGraph()) {
    audioEl.currentTime = audioStartOffset;
    audioEl.play().catch(() => {});
    audioPlayBtn.textContent = "Pause Audio";
  }

  // Schedule multi-photo morphs & clean auto-stop
  let cursorMs = preroll + Math.round((introDur + transitionDuration + 1.45) * 1000);

  if (photos.length > 1) {
    for (let idx = 1; idx < photos.length; idx++) {
      const targetIdx = idx;
      const tid = setTimeout(() => {
        if (isRecording && (!mediaRecorder || mediaRecorder.state !== "recording")) return;
        selectPhoto(targetIdx, "morph");
        impactTime = performance.now();
      }, cursorMs);
      sequenceTimers.push(tid);
      cursorMs += Math.round((transitionDuration + 1.55) * 1000);
    }
  }

  const finalHoldMs = Math.round(holdDuration * 1000);
  const endMs =
    photos.length > 1
      ? cursorMs - Math.round(1.55 * 1000) + finalHoldMs
      : preroll + Math.round((introDur + transitionDuration) * 1000) + finalHoldMs;

  if (isRecording && autoStop) {
    sequenceTimers.push(setTimeout(stopRecording, endMs));
  } else if (!isRecording && audioLoaded) {
    sequenceTimers.push(
      setTimeout(() => {
        if (!mediaRecorder || mediaRecorder.state !== "recording") {
          audioEl.pause();
          audioPlayBtn.textContent = "Play Audio";
        }
      }, endMs)
    );
  }
}

function previewReel() {
  if (activePhotoIdx < 0) {
    showToast("Upload a portrait first");
    return;
  }
  panel.classList.add("collapsed");
  scheduleReelSequence(false, false);
}

// --- 60 FPS 1080x1920 Video Recorder (Muxes Audio) ---
function pickSupportedMime(withAudio) {
  const candidates = withAudio
    ? [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
      ]
    : [
        "video/mp4;codecs=avc1.42E01E",
        "video/mp4",
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
      ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

function startRecording(autoSequence = true) {
  if (activePhotoIdx < 0 && !webcamActive) {
    showToast("Upload a portrait or start webcam first");
    return;
  }
  if (mediaRecorder && mediaRecorder.state === "recording") {
    stopRecording();
    return;
  }

  panel.classList.add("collapsed");
  panelToggle.classList.add("recording-hidden");
  quickDock.classList.add("recording-hidden");
  igSafeOverlay.classList.add("hidden");
  hideToast();

  // Always restart the Reel sequence cleanly before capturing frame 1
  if (!webcamActive) {
    scheduleReelSequence(true, autoSequence);
  } else if (audioLoaded && ensureAudioGraph()) {
    audioEl.currentTime = audioStartOffset;
    audioEl.play().catch(() => {});
  }

  const canvasStream = canvas.captureStream(60);
  const tracks = [...canvasStream.getVideoTracks()];
  let hasAudioTrack = false;

  if (audioLoaded && ensureAudioGraph() && audioDestNode) {
    const audioTracks = audioDestNode.stream.getAudioTracks();
    if (audioTracks.length > 0) {
      tracks.push(audioTracks[0]);
      hasAudioTrack = true;
    }
  }

  const combinedStream = new MediaStream(tracks);
  const mimeType = pickSupportedMime(hasAudioTrack);
  recordedChunks = [];

  try {
    mediaRecorder = new MediaRecorder(combinedStream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 10_000_000, // 10 Mbps keeps crisp ASCII sharp after Instagram compression
    });
  } catch (err) {
    panelToggle.classList.remove("recording-hidden");
    quickDock.classList.remove("recording-hidden");
    updateSafeZoneVisibility();
    showToast("Recording not supported in this browser");
    return;
  }

  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    clearInterval(recTimerInterval);
    clearSequenceTimers();
    if (audioLoaded && !audioEl.paused) {
      audioEl.pause();
      audioPlayBtn.textContent = "Play Audio";
    }

    recBadge.classList.remove("active");
    panelToggle.classList.remove("recording-hidden");
    quickDock.classList.remove("recording-hidden");
    updateSafeZoneVisibility();

    recBtn.textContent = "Manual Rec (V)";
    recBtn.classList.remove("danger");
    dockExportBtn.textContent = "● Export Reel";
    dockExportBtn.classList.remove("danger");
    dockExportBtn.classList.add("primary");

    const finalType = mediaRecorder.mimeType || mimeType || "video/webm";
    const ext = finalType.includes("mp4") ? "mp4" : "webm";
    const blob = new Blob(recordedChunks, { type: finalType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ascii-reel-${reelMode ? "1080x1920" : "full"}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(`Saved ${a.download} — ready for Instagram!`);
  };

  recStartTime = performance.now();
  recBadge.classList.add("active");
  recBtn.textContent = "Stop (V)";
  recBtn.classList.add("danger");
  dockExportBtn.textContent = "■ Stop";
  dockExportBtn.classList.remove("primary");
  dockExportBtn.classList.add("danger");

  recTimerInterval = setInterval(() => {
    const secs = Math.floor((performance.now() - recStartTime) / 1000);
    const mm = String(Math.floor(secs / 60)).padStart(2, "0");
    const ss = String(secs % 60).padStart(2, "0");
    recTimerEl.textContent = `REC ${mm}:${ss}`;
  }, 250);

  mediaRecorder.start(100);
}

function stopRecording() {
  clearSequenceTimers();
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
  }
}

// --- Extra Exports ---
function savePngSnapshot() {
  if (activePhotoIdx < 0 && !webcamActive) {
    showToast("Upload a portrait first");
    return;
  }
  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = `ascii-portrait-${Date.now()}.png`;
  a.click();
  showToast("Saved HD PNG snapshot");
}

function copyPlainAscii() {
  if (activePhotoIdx < 0 || !photos[activePhotoIdx]) {
    showToast("Upload a photo first to copy plain ASCII");
    return;
  }
  const photo = photos[activePhotoIdx];
  const cols = 78;
  const rows = Math.max(20, Math.round((cols / (photo.w / photo.h)) * 0.52));
  const off = document.createElement("canvas");
  off.width = cols;
  off.height = rows;
  const oCtx = off.getContext("2d");
  oCtx.drawImage(photo.el, 0, 0, cols, rows);
  const data = oCtx.getImageData(0, 0, cols, rows).data;

  let mData = null;
  if (removeBg && photo.maskCanvas) {
    const mOff = document.createElement("canvas");
    mOff.width = cols;
    mOff.height = rows;
    mOff.getContext("2d").drawImage(photo.maskCanvas, 0, 0, cols, rows);
    mData = mOff.getContext("2d").getImageData(0, 0, cols, rows).data;
  }

  const ramp = " .:-=+*#%@";
  let out = "";
  for (let r = 0; r < rows; r++) {
    let line = "";
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (mData && mData[idx * 4 + 3] / 255 < bgThreshold) {
        line += " ";
        continue;
      }
      const p = idx * 4;
      if (data[p + 3] < 40) {
        line += " ";
        continue;
      }
      const lum = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
      line += ramp[Math.min(ramp.length - 1, Math.floor(lum * (ramp.length - 1)))];
    }
    out += line.replace(/\s+$/, "") + "\n";
  }

  navigator.clipboard
    .writeText(out)
    .then(() => showToast("Plain ASCII copied to clipboard"))
    .catch(() => showToast("Clipboard blocked — try HTTPS or local server"));
}

function copyShareablePresetLink() {
  const params = new URLSearchParams({
    palette,
    glyph: glyphMode,
    reveal: revealStyle,
    intro: introStyle,
    fx: cutFx,
    cell: String(cellSize),
    cutout: String(Math.round(bgThreshold * 100)),
    speed: String(transitionDuration),
    breeze: String(hairBreezeStrength),
    reel: reelMode ? "1" : "0",
    crt: crtEnabled ? "1" : "0",
  });
  if (glyphMode === "lyrics" && customText.trim()) {
    params.set("text", customText.trim().slice(0, 120));
  }
  const shareUrl = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
  navigator.clipboard
    .writeText(shareUrl)
    .then(() => showToast("Preset link copied to clipboard"))
    .catch(() => showToast("Could not copy URL"));
}

function applyUrlPresets() {
  const params = new URLSearchParams(window.location.search);
  if (!params.toString()) return;

  if (params.has("palette")) setPalette(params.get("palette"), false);
  if (params.has("glyph")) {
    glyphMode = params.get("glyph");
    glyphSelect.value = glyphMode;
    customTextInput.style.display = glyphMode === "lyrics" ? "block" : "none";
  }
  if (params.has("text")) {
    customText = params.get("text");
    customTextInput.value = customText;
  }
  if (params.has("reveal")) {
    revealStyle = params.get("reveal");
    revealSelect.value = revealStyle;
  }
  if (params.has("intro")) {
    introStyle = params.get("intro");
    introStyleSelect.value = introStyle;
  }
  if (params.has("fx")) {
    cutFx = params.get("fx");
    cutFxSelect.value = cutFx;
  }
  if (params.has("cell")) {
    cellSize = Math.min(8, Math.max(2, Number(params.get("cell")) || 3));
    slCell.value = cellSize;
    valCell.textContent = `${cellSize}px`;
  }
  if (params.has("cutout")) {
    const pct = Math.min(85, Math.max(15, Number(params.get("cutout")) || 45));
    bgThreshold = pct / 100;
    slCutout.value = pct;
    valCutout.textContent = `${pct}%`;
  }
  if (params.has("speed")) {
    transitionDuration = Math.min(3.2, Math.max(0.7, Number(params.get("speed")) || 1.75));
    slSpeed.value = transitionDuration;
    valSpeed.textContent = `${transitionDuration.toFixed(2)}s`;
  }
  if (params.has("breeze")) {
    hairBreezeStrength = Math.min(2.2, Math.max(0, Number(params.get("breeze")) || 1.0));
    slBreeze.value = hairBreezeStrength;
    valBreeze.textContent = `${hairBreezeStrength.toFixed(1)}x`;
  }
  if (params.has("reel")) {
    reelMode = params.get("reel") === "1";
    chkReel.checked = reelMode;
  }
  if (params.has("crt")) {
    crtEnabled = params.get("crt") === "1";
    chkCrt.checked = crtEnabled;
  }
}

// --- One-Click Presets ---
function applyLookPreset(name) {
  if (name === "reel2am") {
    setPalette("true", false);
    revealStyle = "converge";
    glyphMode = "ascii";
    introStyle = "vscode";
    cutFx = "glitch";
    crtEnabled = false;
    sparksEnabled = true;
    cellSize = 3;
  } else if (name === "matrix") {
    setPalette("matrix", false);
    revealStyle = "rain";
    glyphMode = "code";
    introStyle = "terminal";
    cutFx = "glitch";
    crtEnabled = true;
    sparksEnabled = true;
    cellSize = 4;
  } else if (name === "cyberlyrics") {
    setPalette("cyber", false);
    revealStyle = "vortex";
    glyphMode = "lyrics";
    introStyle = "vscode";
    cutFx = "zoom";
    crtEnabled = true;
    sparksEnabled = true;
    cellSize = 4;
  } else if (name === "goldfilm") {
    setPalette("gold", false);
    revealStyle = "shockwave";
    glyphMode = "ascii";
    introStyle = "vscode";
    cutFx = "flash";
    crtEnabled = true;
    sparksEnabled = true;
    cellSize = 3;
  }

  revealSelect.value = revealStyle;
  glyphSelect.value = glyphMode;
  introStyleSelect.value = introStyle;
  cutFxSelect.value = cutFx;
  customTextInput.style.display = glyphMode === "lyrics" ? "block" : "none";
  chkCrt.checked = crtEnabled;
  chkSparks.checked = sparksEnabled;
  slCell.value = cellSize;
  valCell.textContent = `${cellSize}px`;

  rebuildBackgroundGrid();
  if (activePhotoIdx >= 0 && photos[activePhotoIdx]) {
    buildCellsFromPhoto(photos[activePhotoIdx], "assemble", false);
  }
  showToast("Preset applied");
}

function setPalette(p, rebuild = true) {
  if (!["true", "matrix", "cyber", "gold", "noir"].includes(p)) return;
  palette = p;
  document.querySelectorAll("#palette-chips .chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.palette === p);
  });
  if (rebuild) rebuildCurrent(true);
}

function rebuildCurrent(preserveTime = true) {
  if (activePhotoIdx >= 0 && photos[activePhotoIdx]) {
    buildCellsFromPhoto(photos[activePhotoIdx], "assemble", preserveTime);
  }
}

function replayPortraitOnly() {
  if (activePhotoIdx < 0) return;
  clearSequenceTimers();
  activeIntroDuration = 0;
  animMode = "assemble";
  staticBaked = false;
  startTime = performance.now();
  impactTime = startTime;
}

// --- Responsive 1080x1920 Reel Sizing ---
function resizeCanvas() {
  if (reelMode) {
    // True 1080x1920 backing pixels (540x960 logical @ 2x) scaled smoothly to fit any screen
    stageW = 540;
    stageH = 960;
    backingDpr = 2;

    const availH = window.innerHeight - 16;
    const availW = window.innerWidth - 16;
    let cssH = availH;
    let cssW = (cssH * 9) / 16;
    if (cssW > availW) {
      cssW = availW;
      cssH = (cssW * 16) / 9;
    }

    canvas.width = stageW * backingDpr;
    canvas.height = stageH * backingDpr;
    canvas.style.width = `${Math.round(cssW)}px`;
    canvas.style.height = `${Math.round(cssH)}px`;
    canvas.classList.add("reel-guide");
  } else {
    stageW = window.innerWidth;
    stageH = window.innerHeight;
    backingDpr = window.devicePixelRatio || 1;

    canvas.width = stageW * backingDpr;
    canvas.height = stageH * backingDpr;
    canvas.style.width = `${stageW}px`;
    canvas.style.height = `${stageH}px`;
    canvas.classList.remove("reel-guide");
  }

  ctx.setTransform(backingDpr, 0, 0, backingDpr, 0, 0);
  updateSafeZoneVisibility();
  initSparks();
  rebuildBackgroundGrid();

  if (activePhotoIdx >= 0 && photos[activePhotoIdx]) {
    buildCellsFromPhoto(photos[activePhotoIdx], "assemble", true);
  }
}

// --- UI Event Wiring ---
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".tab-pane").forEach((p) => {
      p.classList.toggle("active", p.dataset.pane === target);
    });
  });
});

document.getElementById("landing-upload").addEventListener("click", () => fileInput.click());
document.getElementById("landing-demo").addEventListener("click", loadDemoPortrait);
document.getElementById("landing-webcam").addEventListener("click", startWebcam);

document.getElementById("dock-upload").addEventListener("click", () => fileInput.click());
document.getElementById("dock-preview").addEventListener("click", previewReel);
dockMorphBtn.addEventListener("click", () => {
  if (photos.length < 2) return showToast("Add 2+ photos to morph between them");
  selectPhoto((activePhotoIdx + 1) % photos.length, "morph");
});
dockExportBtn.addEventListener("click", () => startRecording(true));
document.getElementById("dock-controls").addEventListener("click", () => panel.classList.toggle("collapsed"));

// Reel Tab listeners
document.getElementById("rec-auto-btn").addEventListener("click", () => startRecording(true));
document.getElementById("preview-reel-btn").addEventListener("click", previewReel);
recBtn.addEventListener("click", () => startRecording(false));
document.getElementById("save-png-btn").addEventListener("click", savePngSnapshot);
document.getElementById("copy-ascii-btn").addEventListener("click", copyPlainAscii);
document.getElementById("share-preset-btn").addEventListener("click", copyShareablePresetLink);

introStyleSelect.addEventListener("change", () => {
  introStyle = introStyleSelect.value;
});
slIntro.addEventListener("input", () => {
  introSeconds = Number(slIntro.value);
  valIntro.textContent = `${introSeconds.toFixed(1)}s`;
});
cutFxSelect.addEventListener("change", () => {
  cutFx = cutFxSelect.value;
});
chkCaptions.addEventListener("change", () => {
  showCaptions = chkCaptions.checked;
});
hookTextInput.addEventListener("input", () => {
  hookText = hookTextInput.value;
});
revealTextInput.addEventListener("input", () => {
  revealText = revealTextInput.value;
});
handleTextInput.addEventListener("input", () => {
  handleText = handleTextInput.value;
});
chkReel.addEventListener("change", () => {
  reelMode = chkReel.checked;
  resizeCanvas();
});
chkSafe.addEventListener("change", () => {
  showSafeZone = chkSafe.checked;
  updateSafeZoneVisibility();
});
chkCam.addEventListener("change", () => {
  cameraPushEnabled = chkCam.checked;
});
slHold.addEventListener("input", () => {
  holdDuration = Number(slHold.value);
  valHold.textContent = `${holdDuration.toFixed(1)}s`;
});

// Media & Panel listeners
document.getElementById("add-photo-btn").addEventListener("click", () => fileInput.click());
document.getElementById("replay-btn").addEventListener("click", replayPortraitOnly);
document.getElementById("next-photo-btn").addEventListener("click", () => {
  if (photos.length < 2) return showToast("Add 2+ photos to morph between them");
  selectPhoto((activePhotoIdx + 1) % photos.length, "morph");
});
document.getElementById("prev-photo-btn").addEventListener("click", () => {
  if (photos.length < 2) return showToast("Add 2+ photos to morph between them");
  selectPhoto((activePhotoIdx - 1 + photos.length) % photos.length, "morph");
});

panelToggle.addEventListener("click", () => panel.classList.toggle("collapsed"));
document.getElementById("panel-close").addEventListener("click", () => panel.classList.add("collapsed"));
recBadge.addEventListener("click", stopRecording);

document.getElementById("preset-chips").addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (btn) applyLookPreset(btn.dataset.preset);
});

document.getElementById("palette-chips").addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (btn) setPalette(btn.dataset.palette);
});

revealSelect.addEventListener("change", () => {
  revealStyle = revealSelect.value;
  replayPortraitOnly();
});

glyphSelect.addEventListener("change", () => {
  glyphMode = glyphSelect.value;
  customTextInput.style.display = glyphMode === "lyrics" ? "block" : "none";
  rebuildCurrent(true);
});
customTextInput.style.display = "none";

customTextInput.addEventListener("input", () => {
  customText = customTextInput.value;
  if (glyphMode === "lyrics") rebuildCurrent(true);
});

slCell.addEventListener("input", () => {
  cellSize = Number(slCell.value);
  valCell.textContent = `${cellSize}px`;
  rebuildBackgroundGrid();
  rebuildCurrent(true);
});

slCutout.addEventListener("input", () => {
  bgThreshold = Number(slCutout.value) / 100;
  valCutout.textContent = `${slCutout.value}%`;
  rebuildCurrent(true);
});

slSpeed.addEventListener("input", () => {
  transitionDuration = Number(slSpeed.value);
  valSpeed.textContent = `${transitionDuration.toFixed(2)}s`;
});

slBreeze.addEventListener("input", () => {
  hairBreezeStrength = Number(slBreeze.value);
  valBreeze.textContent = `${hairBreezeStrength.toFixed(1)}x`;
});

chkBg.addEventListener("change", () => {
  removeBg = chkBg.checked;
  rebuildCurrent(true);
});
chkFill.addEventListener("change", () => {
  colorDepthFill = chkFill.checked;
  staticBaked = false;
});
chkDots.addEventListener("change", () => {
  showDotGrid = chkDots.checked;
  rebuildBackgroundGrid();
});
chkSparks.addEventListener("change", () => {
  sparksEnabled = chkSparks.checked;
});
chkCrt.addEventListener("change", () => {
  crtEnabled = chkCrt.checked;
});
chkParallax.addEventListener("change", () => {
  parallaxEnabled = chkParallax.checked;
});
chkRipple.addEventListener("change", () => {
  mouseRippleEnabled = chkRipple.checked;
});
chkAutoMorph.addEventListener("change", () => {
  autoMorph = chkAutoMorph.checked;
  lastAutoMorphTime = performance.now();
});

// Audio UI wiring
document.getElementById("audio-upload-btn").addEventListener("click", () => audioInput.click());
audioInput.addEventListener("change", (e) => {
  if (e.target.files && e.target.files[0]) loadAudioFile(e.target.files[0]);
  e.target.value = "";
});
audioPlayBtn.addEventListener("click", () => {
  if (!audioLoaded) return;
  ensureAudioGraph();
  if (audioEl.paused) {
    audioEl.currentTime = audioStartOffset;
    audioEl.play().catch(() => {});
    audioPlayBtn.textContent = "Pause Audio";
  } else {
    audioEl.pause();
    audioPlayBtn.textContent = "Play Audio";
  }
});
slAudioStart.addEventListener("input", () => {
  audioStartOffset = Number(slAudioStart.value);
  valAudioStart.textContent = `${audioStartOffset.toFixed(1)}s`;
});
audioClearBtn.addEventListener("click", clearAudio);
chkBeatPulse.addEventListener("change", () => {
  beatPulseEnabled = chkBeatPulse.checked;
});
chkBeatMorph.addEventListener("change", () => {
  beatMorphEnabled = chkBeatMorph.checked;
});

// Webcam UI wiring
webcamBtn.addEventListener("click", startWebcam);
chkWebcamBg.addEventListener("change", () => {
  webcamBgEnabled = chkWebcamBg.checked;
});

// File upload, Drag & Drop, Clipboard Paste
fileInput.addEventListener("change", (e) => {
  addImageFiles(e.target.files);
  e.target.value = "";
});

window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  e.preventDefault();
  const dropped = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
  const imgs = dropped.filter((f) => f.type.startsWith("image/"));
  const aud = dropped.find((f) => f.type.startsWith("audio/"));
  if (imgs.length) addImageFiles(imgs);
  if (aud) loadAudioFile(aud);
});

window.addEventListener("paste", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  const files = [];
  for (const item of items) {
    if (item.type.startsWith("image/")) files.push(item.getAsFile());
  }
  if (files.length) addImageFiles(files);
});

// Scaled Mouse & Touch Pointer Tracking (accurate on CSS-scaled 1080x1920 Reel canvas)
function updatePointerFromClient(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  pointer.x = ((clientX - rect.left) / rect.width) * stageW;
  pointer.y = ((clientY - rect.top) / rect.height) * stageH;
  pointer.active = true;
  pointer.lastMove = performance.now();

  const nx = (pointer.x / stageW - 0.5) * 2;
  const ny = (pointer.y / stageH - 0.5) * 2;
  parallax.targetX = -nx * 7;
  parallax.targetY = -ny * 5;
}

canvas.addEventListener("mousemove", (e) => updatePointerFromClient(e.clientX, e.clientY));
canvas.addEventListener("mouseleave", () => {
  pointer.active = false;
});
canvas.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches[0]) updatePointerFromClient(e.touches[0].clientX, e.touches[0].clientY);
  },
  { passive: true }
);
canvas.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches[0]) updatePointerFromClient(e.touches[0].clientX, e.touches[0].clientY);
  },
  { passive: true }
);
canvas.addEventListener("touchend", () => {
  pointer.active = false;
});

// Keyboard Shortcuts
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") {
    return;
  }

  const key = e.key.toLowerCase();
  if (key === "h") {
    panel.classList.toggle("collapsed");
  } else if (key === "r" || e.code === "Space") {
    e.preventDefault();
    previewReel();
  } else if (key === "u") {
    fileInput.click();
  } else if (key === "n" || e.key === "ArrowRight") {
    if (photos.length > 1) selectPhoto((activePhotoIdx + 1) % photos.length, "morph");
  } else if (key === "p" || e.key === "ArrowLeft") {
    if (photos.length > 1) selectPhoto((activePhotoIdx - 1 + photos.length) % photos.length, "morph");
  } else if (key === "v") {
    startRecording(false);
  } else if (key === "b") {
    removeBg = !removeBg;
    chkBg.checked = removeBg;
    rebuildCurrent(true);
  } else if (key === "c") {
    colorDepthFill = !colorDepthFill;
    chkFill.checked = colorDepthFill;
    staticBaked = false;
  } else if (key === "g") {
    showDotGrid = !showDotGrid;
    chkDots.checked = showDotGrid;
    rebuildBackgroundGrid();
  } else if (key === "1") setPalette("true");
  else if (key === "2") setPalette("matrix");
  else if (key === "3") setPalette("cyber");
  else if (key === "4") setPalette("gold");
  else if (key === "5") setPalette("noir");
  else if ((key === "+" || key === "=") && cellSize > 2) {
    cellSize -= 1;
    slCell.value = cellSize;
    valCell.textContent = `${cellSize}px`;
    rebuildBackgroundGrid();
    rebuildCurrent(true);
  } else if ((key === "-" || key === "_") && cellSize < 8) {
    cellSize += 1;
    slCell.value = cellSize;
    valCell.textContent = `${cellSize}px`;
    rebuildBackgroundGrid();
    rebuildCurrent(true);
  }
});

window.addEventListener("resize", resizeCanvas);

// Boot
applyUrlPresets();
resizeCanvas();
requestAnimationFrame(render);
