const ASCII_RAMP = " .,:;-~=+*i!l1tfjrxnuvczoahkbdpqwmZO0QLCJUXY#%&8BWM@";
const CODE_SNIPPET =
  "const render=(t)=>{ctx.drawImage(bg,0,0);for(const c of cells){const p=ease(t);ctx.fillText(c.ch,c.x,c.y);}requestAnimationFrame(render);};";
const RECORD_PREROLL_MS = 220; // Brief clean dot-grid lead-in so encoder never clips frame 1

// State
let cellSize = 3;
let bgThreshold = 0.45;
let transitionDuration = 1.75;
let hairBreezeStrength = 1.0;
let glyphMode = "ascii";
let customText = "Dilruba Dilnasheen ";
let palette = "true";

let removeBg = true;
let colorDepthFill = true;
let showDotGrid = true;
let mouseRippleEnabled = true;
let reelMode = false;
let autoMorph = false;

let stageW = window.innerWidth;
let stageH = window.innerHeight;

const photos = [];
let activePhotoIdx = -1;

let staticCells = [];
let hairCells = [];
let staticBaked = false;
let animMode = "assemble";
let startTime = performance.now();
let lastAutoMorphTime = performance.now();

const pointer = { x: -9999, y: -9999, active: false, lastMove: 0 };

let selfieSeg = null;
let segResolver = null;
let mediaRecorder = null;
let recordedChunks = [];
let recStartTime = 0;
let recTimerInterval = null;
let autoStopTimer = null;
let toastTimer = null;

// DOM & Canvases
const canvas = document.getElementById("ascii-canvas");
const ctx = canvas.getContext("2d");
const bgCanvas = document.createElement("canvas");
const bgCtx = bgCanvas.getContext("2d");
const staticCanvas = document.createElement("canvas");
const staticCtx = staticCanvas.getContext("2d");

const landing = document.getElementById("landing");
const panel = document.getElementById("panel");
const panelToggle = document.getElementById("panel-toggle");
const recBadge = document.getElementById("rec-badge");
const recTimerEl = document.getElementById("rec-timer");
const photoQueueEl = document.getElementById("photo-queue");
const fileInput = document.getElementById("file-input");
const toastEl = document.getElementById("toast");

const slCell = document.getElementById("sl-cell");
const slCutout = document.getElementById("sl-cutout");
const slSpeed = document.getElementById("sl-speed");
const slBreeze = document.getElementById("sl-breeze");
const valCell = document.getElementById("val-cell");
const valCutout = document.getElementById("val-cutout");
const valSpeed = document.getElementById("val-speed");
const valBreeze = document.getElementById("val-breeze");
const glyphSelect = document.getElementById("glyph-mode");
const customTextInput = document.getElementById("custom-text");

const chkBg = document.getElementById("chk-bg");
const chkFill = document.getElementById("chk-fill");
const chkDots = document.getElementById("chk-dots");
const chkRipple = document.getElementById("chk-ripple");
const chkReel = document.getElementById("chk-reel");
const chkAutoMorph = document.getElementById("auto-morph-chk");
const recBtn = document.getElementById("rec-btn");

function showToast(msg, keepOpen = false) {
  if (mediaRecorder && mediaRecorder.state === "recording") return;
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.classList.add("visible");
  if (!keepOpen) {
    toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 1600);
  }
}

function hideToast() {
  clearTimeout(toastTimer);
  toastEl.classList.remove("visible");
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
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

function initSegmenter() {
  if (selfieSeg) return selfieSeg;
  if (typeof SelfieSegmentation === "undefined") return null;

  selfieSeg = new SelfieSegmentation({
    locateFile: (file) =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`,
  });
  selfieSeg.setOptions({ modelSelection: 0 });
  selfieSeg.onResults((results) => {
    if (!segResolver) return;
    const resolve = segResolver;
    segResolver = null;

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
    resolve(mCanvas);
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

function getGlyphFont() {
  const mult = glyphMode === "ascii" ? 1.48 : 1.32;
  const fontSize = Math.max(4, Math.round(cellSize * mult));
  return `700 ${fontSize}px "JetBrains Mono", "Fira Code", Consolas, monospace`;
}

function rebuildBackgroundGrid() {
  const dpr = window.devicePixelRatio || 1;

  bgCanvas.width = stageW * dpr;
  bgCanvas.height = stageH * dpr;
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  staticCanvas.width = stageW * dpr;
  staticCanvas.height = stageH * dpr;
  staticCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  staticCtx.drawImage(bgCanvas, 0, 0, stageW, stageH);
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

function getActiveTextStream() {
  if (glyphMode === "binary") return "0100110101100101";
  if (glyphMode === "code") return CODE_SNIPPET;
  const cleaned = (customText || "ASCII ").replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned + " · " : "ASCII · ";
}

function buildCellsFromPhoto(photo, mode = "assemble", preserveTime = false) {
  const prevAll = mode === "morph" ? staticCells.concat(hairCells) : [];
  const { el: source, w: srcW, h: srcH, maskCanvas, isPreTransparent } = photo;

  const totalCols = Math.floor(stageW / cellSize);
  const totalRows = Math.floor(stageH / cellSize);

  const maxH = Math.max(40, Math.floor(totalRows * 0.90));
  const maxW = Math.max(40, Math.floor(totalCols * 0.88));
  const aspect = srcW / srcH;

  let drawCols = maxW;
  let drawRows = Math.round(drawCols / aspect);
  if (drawRows > maxH) {
    drawRows = maxH;
    drawCols = Math.round(drawRows * aspect);
  }

  const startCol = Math.floor((totalCols - drawCols) / 2);
  const startRow = Math.floor((totalRows - drawRows) / 2);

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

      allNew.push({
        homeX,
        homeY,
        offsetX: Math.cos(radialAngle + angleJitter) * spreadDist,
        offsetY: Math.sin(radialAngle + angleJitter) * spreadDist,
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
  landing.classList.add("hidden");

  if (!preserveTime) {
    animMode = mode === "morph" && prevAll.length > 0 ? "morph" : "assemble";
    startTime = performance.now();
    lastAutoMorphTime = startTime;
  }
}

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

    div.addEventListener("click", () => selectPhoto(idx, "morph"));
    photoQueueEl.appendChild(div);
  });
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
    landing.classList.remove("hidden");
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
    if (photos.length > 1) {
      showToast(`${photos.length} portraits ready — press N to morph`);
    }
  } else {
    landing.classList.remove("hidden");
  }
}

function loadDemoPortrait() {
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
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  if (reelMode) {
    stageH = window.innerHeight;
    stageW = Math.min(window.innerWidth, Math.round((stageH * 9) / 16));
    canvas.classList.add("reel-guide");
  } else {
    stageW = window.innerWidth;
    stageH = window.innerHeight;
    canvas.classList.remove("reel-guide");
  }

  canvas.width = stageW * dpr;
  canvas.height = stageH * dpr;
  canvas.style.width = `${stageW}px`;
  canvas.style.height = `${stageH}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  rebuildBackgroundGrid();
  if (activePhotoIdx >= 0 && photos[activePhotoIdx]) {
    buildCellsFromPhoto(photos[activePhotoIdx], "assemble", true);
  }
}

function applyRipple(x, y) {
  if (!mouseRippleEnabled || !pointer.active) return [x, y];
  const dx = x - pointer.x;
  const dy = y - pointer.y;
  const distSq = dx * dx + dy * dy;
  const radius = 82;
  if (distSq >= radius * radius || distSq < 0.001) return [x, y];

  const dist = Math.sqrt(distSq);
  const force = Math.pow(1 - dist / radius, 2) * 16;
  return [x + (dx / dist) * force, y + (dy / dist) * force];
}

function drawTransitionList(list, elapsed, maxSway) {
  const half = cellSize / 2;
  for (let i = 0; i < list.length; i++) {
    const cell = list[i];

    if (animMode === "morph") {
      const delay = Math.max(0, cell.distNorm * (transitionDuration * 0.25) + cell.timingJitter);
      const rawT = (elapsed - delay) / (transitionDuration * 0.72);
      const t = Math.min(1, Math.max(0, rawT));
      const eased = easeInOutCubic(t);
      const arc = Math.sin(t * Math.PI);

      let x = cell.fromX + (cell.homeX - cell.fromX) * eased + cell.arcX * arc;
      let y = cell.fromY + (cell.homeY - cell.fromY) * eased + cell.arcY * arc;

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
    } else {
      const delay = Math.max(0, cell.distNorm * (transitionDuration * 0.48) + cell.timingJitter);
      const rawT = (elapsed - delay) / (transitionDuration * 0.56);
      if (rawT <= 0) continue;

      const t = Math.min(1, rawT);
      const eased = easeOutQuart(t);
      const remaining = 1 - eased;

      let x = cell.homeX + cell.offsetX * remaining;
      let y = cell.homeY + cell.offsetY * remaining;

      if (cell.hairWeight > 0 && hairBreezeStrength > 0) {
        const breeze = Math.sin(cell.row * 0.045 - elapsed * 2.1 + cell.strandPhase);
        x += breeze * maxSway * cell.hairWeight * eased;
      }

      ctx.globalAlpha = Math.min(1, t * 1.35) * cell.edgeAlpha;
      if (colorDepthFill && t > 0.72) {
        ctx.fillStyle = cell.tint;
        ctx.fillRect(x - half, y - half, cellSize, cellSize);
      }
      ctx.fillStyle = cell.color;
      ctx.fillText(cell.char, x, y);
    }
  }
}

function render(now) {
  const elapsed = (now - startTime) / 1000;
  const maxSway = cellSize * 0.55 * hairBreezeStrength;
  const isSettled = elapsed >= transitionDuration + 0.25;

  if (autoMorph && photos.length > 1 && isSettled && now - lastAutoMorphTime > 4500) {
    selectPhoto((activePhotoIdx + 1) % photos.length, "morph");
  }

  if (activePhotoIdx < 0) {
    ctx.drawImage(bgCanvas, 0, 0, stageW, stageH);
    requestAnimationFrame(render);
    return;
  }

  const rippleActive = mouseRippleEnabled && pointer.active && now - pointer.lastMove < 2500;

  if (!isSettled) {
    ctx.drawImage(bgCanvas, 0, 0, stageW, stageH);
    ctx.font = getGlyphFont();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    drawTransitionList(staticCells, elapsed, maxSway);
    drawTransitionList(hairCells, elapsed, maxSway);
    ctx.globalAlpha = 1;
  } else if (rippleActive) {
    ctx.drawImage(bgCanvas, 0, 0, stageW, stageH);
    ctx.font = getGlyphFont();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const half = cellSize / 2;

    for (let i = 0; i < staticCells.length; i++) {
      const cell = staticCells[i];
      const [rx, ry] = applyRipple(cell.homeX, cell.homeY);
      ctx.globalAlpha = cell.edgeAlpha;
      if (colorDepthFill) {
        ctx.fillStyle = cell.tint;
        ctx.fillRect(rx - half, ry - half, cellSize, cellSize);
      }
      ctx.fillStyle = cell.color;
      ctx.fillText(cell.char, rx, ry);
    }

    for (let i = 0; i < hairCells.length; i++) {
      const cell = hairCells[i];
      const breeze =
        hairBreezeStrength > 0
          ? Math.sin(cell.row * 0.045 - elapsed * 2.1 + cell.strandPhase) * maxSway * cell.hairWeight
          : 0;
      const [rx, ry] = applyRipple(cell.homeX + breeze, cell.homeY);
      ctx.globalAlpha = cell.edgeAlpha;
      if (colorDepthFill) {
        ctx.fillStyle = cell.tint;
        ctx.fillRect(rx - half, ry - half, cellSize, cellSize);
      }
      ctx.fillStyle = cell.color;
      ctx.fillText(cell.char, rx, ry);
    }
    ctx.globalAlpha = 1;
  } else {
    if (!staticBaked) bakeStaticLayer();
    ctx.drawImage(staticCanvas, 0, 0, stageW, stageH);

    if (hairCells.length > 0) {
      ctx.font = getGlyphFont();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const half = cellSize / 2;

      for (let i = 0; i < hairCells.length; i++) {
        const cell = hairCells[i];
        const breeze =
          hairBreezeStrength > 0
            ? Math.sin(cell.row * 0.045 - elapsed * 2.1 + cell.strandPhase) * maxSway * cell.hairWeight
            : 0;
        const x = cell.homeX + breeze;
        const y = cell.homeY;

        ctx.globalAlpha = cell.edgeAlpha;
        if (colorDepthFill) {
          ctx.fillStyle = cell.tint;
          ctx.fillRect(x - half, y - half, cellSize, cellSize);
        }
        ctx.fillStyle = cell.color;
        ctx.fillText(cell.char, x, y);
      }
      ctx.globalAlpha = 1;
    }
  }

  requestAnimationFrame(render);
}

// --- 60 FPS Built-In Video Recorder ---
function pickSupportedMime() {
  const candidates = [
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

function restartForRecording(useFirstPhoto) {
  if (useFirstPhoto && photos.length > 1) {
    selectPhoto(0, "assemble");
  }
  animMode = "assemble";
  staticBaked = false;
  startTime = performance.now() + RECORD_PREROLL_MS;
  lastAutoMorphTime = startTime;

  // Paint a clean background frame synchronously so frame 1 never flashes the settled portrait
  ctx.drawImage(bgCanvas, 0, 0, stageW, stageH);
}

function startRecording(autoSequence = false) {
  if (activePhotoIdx < 0) {
    showToast("Upload a portrait first before recording");
    return;
  }
  if (mediaRecorder && mediaRecorder.state === "recording") {
    stopRecording();
    return;
  }

  // Hide UI and reset animation BEFORE starting the stream capture
  panel.classList.add("collapsed");
  panelToggle.classList.add("recording-hidden");
  hideToast();
  restartForRecording(autoSequence);

  const mimeType = pickSupportedMime();
  const stream = canvas.captureStream(60);
  recordedChunks = [];

  try {
    mediaRecorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 8_000_000,
    });
  } catch (err) {
    panelToggle.classList.remove("recording-hidden");
    showToast("Recording not supported in this browser");
    return;
  }

  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    clearInterval(recTimerInterval);
    clearTimeout(autoStopTimer);
    recBadge.classList.remove("active");
    panelToggle.classList.remove("recording-hidden");
    recBtn.textContent = "Record (V)";
    recBtn.classList.remove("danger");
    recBtn.classList.add("primary");

    const finalType = mediaRecorder.mimeType || mimeType || "video/webm";
    const ext = finalType.includes("mp4") ? "mp4" : "webm";
    const blob = new Blob(recordedChunks, { type: finalType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ascii-portrait-${reelMode ? "9x16" : "full"}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(`Saved ${a.download}`);
  };

  recStartTime = performance.now();
  recBadge.classList.add("active");
  recBtn.textContent = "Stop (V)";
  recBtn.classList.remove("primary");
  recBtn.classList.add("danger");

  recTimerInterval = setInterval(() => {
    const secs = Math.floor((performance.now() - recStartTime) / 1000);
    const mm = String(Math.floor(secs / 60)).padStart(2, "0");
    const ss = String(secs % 60).padStart(2, "0");
    recTimerEl.textContent = `REC ${mm}:${ss}`;
  }, 250);

  mediaRecorder.start(100);

  if (autoSequence) {
    if (photos.length > 1) {
      const stepMs = Math.round((transitionDuration + 1.6) * 1000);
      let step = 1;
      const runNext = () => {
        if (!mediaRecorder || mediaRecorder.state !== "recording") return;
        if (step < photos.length) {
          selectPhoto(step, "morph");
          step++;
          autoStopTimer = setTimeout(runNext, stepMs);
        } else {
          autoStopTimer = setTimeout(stopRecording, 1800);
        }
      };
      autoStopTimer = setTimeout(runNext, stepMs + RECORD_PREROLL_MS);
    } else {
      autoStopTimer = setTimeout(
        stopRecording,
        Math.round((transitionDuration + 2.8) * 1000) + RECORD_PREROLL_MS
      );
    }
  }
}

function stopRecording() {
  clearTimeout(autoStopTimer);
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
  }
}

function rebuildCurrent(preserveTime = true) {
  if (activePhotoIdx >= 0 && photos[activePhotoIdx]) {
    buildCellsFromPhoto(photos[activePhotoIdx], "assemble", preserveTime);
  }
}

// --- UI Wiring ---
document.getElementById("landing-upload").addEventListener("click", () => fileInput.click());
document.getElementById("landing-demo").addEventListener("click", loadDemoPortrait);
document.getElementById("add-photo-btn").addEventListener("click", () => fileInput.click());
document.getElementById("replay-btn").addEventListener("click", () => {
  if (activePhotoIdx < 0) return;
  animMode = "assemble";
  staticBaked = false;
  startTime = performance.now();
});
document.getElementById("next-photo-btn").addEventListener("click", () => {
  if (photos.length < 2) return showToast("Add 2+ photos to morph between them");
  selectPhoto((activePhotoIdx + 1) % photos.length, "morph");
});
document.getElementById("prev-photo-btn").addEventListener("click", () => {
  if (photos.length < 2) return showToast("Add 2+ photos to morph between them");
  selectPhoto((activePhotoIdx - 1 + photos.length) % photos.length, "morph");
});

panelToggle.addEventListener("click", () => panel.classList.toggle("collapsed"));
recBadge.addEventListener("click", stopRecording);
recBtn.addEventListener("click", () => startRecording(false));
document.getElementById("rec-auto-btn").addEventListener("click", () => startRecording(true));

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

document.getElementById("palette-chips").addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  setPalette(btn.dataset.palette);
});

function setPalette(p) {
  palette = p;
  document.querySelectorAll("#palette-chips .chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.palette === p);
  });
  rebuildCurrent(true);
}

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
chkRipple.addEventListener("change", () => {
  mouseRippleEnabled = chkRipple.checked;
});
chkReel.addEventListener("change", () => {
  reelMode = chkReel.checked;
  resizeCanvas();
});
chkAutoMorph.addEventListener("change", () => {
  autoMorph = chkAutoMorph.checked;
  lastAutoMorphTime = performance.now();
});

fileInput.addEventListener("change", (e) => {
  addImageFiles(e.target.files);
  e.target.value = "";
});

window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  e.preventDefault();
  addImageFiles(e.dataTransfer && e.dataTransfer.files);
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

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = e.clientX - rect.left;
  pointer.y = e.clientY - rect.top;
  pointer.active = true;
  pointer.lastMove = performance.now();
});

canvas.addEventListener("mouseleave", () => {
  pointer.active = false;
});

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") {
    return;
  }

  const key = e.key.toLowerCase();
  if (key === "h") {
    panel.classList.toggle("collapsed");
  } else if (key === "r" || e.code === "Space") {
    e.preventDefault();
    if (activePhotoIdx >= 0) {
      animMode = "assemble";
      staticBaked = false;
      startTime = performance.now();
    }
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

resizeCanvas();
requestAnimationFrame(render);
