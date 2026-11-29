import { PRESETS } from '../data/presets';
import {
  BodySkinMask,
  isBodySegmenterReady,
  segmentBodySkin,
} from './bodySegmentation';
import {
  BrushStroke,
  EditState,
  FrameStyle,
  HistogramData,
  PresetDefinition,
  TextLayer,
} from '../types/editor';

export type MediaSource = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

export function getSourceDimensions(source: MediaSource): { width: number; height: number } {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  return { width: source.width, height: source.height };
}

export function getTransformedBaseSize(
  srcWidth: number,
  srcHeight: number,
  rotation90: 0 | 90 | 180 | 270
): { width: number; height: number } {
  if (rotation90 === 90 || rotation90 === 270) {
    return { width: srcHeight, height: srcWidth };
  }
  return { width: srcWidth, height: srcHeight };
}

export function getPresetById(id: string): PresetDefinition {
  return PRESETS.find((p) => p.id === id) || PRESETS[0];
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

const FRAME_COLORS: Record<Exclude<FrameStyle, 'none'>, string> = {
  'gallery-white': '#F7F7F5',
  'warm-paper': '#EFECE4',
  'darkroom-slate': '#27272A',
  'jet-black': '#09090B',
};

export interface RenderWorkspace {
  baseCanvas: HTMLCanvasElement;
  workCanvas: HTMLCanvasElement;
  strokeCanvas: HTMLCanvasElement;
  prevFrameCanvas: HTMLCanvasElement;
  currFrameCanvas: HTMLCanvasElement;
  hasPrevFrame: boolean;
  hasCurrFrame: boolean;
  lastVideoTimeSec: number;
  lastFrameChangeMs: number;
  frameIntervalMs: number;
  bodySkinMask: BodySkinMask | null;
  maskSourceKey: string;
  maskVideoTimeSec: number;
}

export function createRenderWorkspace(): RenderWorkspace {
  return {
    baseCanvas: document.createElement('canvas'),
    workCanvas: document.createElement('canvas'),
    strokeCanvas: document.createElement('canvas'),
    prevFrameCanvas: document.createElement('canvas'),
    currFrameCanvas: document.createElement('canvas'),
    hasPrevFrame: false,
    hasCurrFrame: false,
    lastVideoTimeSec: -1,
    lastFrameChangeMs: 0,
    frameIntervalMs: 33.3,
    bodySkinMask: null,
    maskSourceKey: '',
    maskVideoTimeSec: -1,
  };
}

export interface RenderOptions {
  applyCrop?: boolean;
  includeFrame?: boolean;
  skipPixelEffects?: boolean;
  isVideoFrame?: boolean;
  stabilizeTimeSec?: number;
  workspace?: RenderWorkspace;
}

export function renderEditedCanvas(
  source: MediaSource,
  targetCanvas: HTMLCanvasElement,
  editState: EditState,
  options: RenderOptions = {}
): void {
  const {
    applyCrop = true,
    includeFrame = true,
    skipPixelEffects = false,
    isVideoFrame = false,
    stabilizeTimeSec = 0,
    workspace,
  } = options;

  const { width: srcW, height: srcH } = getSourceDimensions(source);
  if (!srcW || !srcH) return;

  const { transform, adjustments, video, presetId, strokes, textLayers, frame } = editState;
  const baseSize = getTransformedBaseSize(srcW, srcH, transform.rotation90);

  // 1. Render transformed base (rotation90 + flip + auto-zoomed straighten + video stabilization margin)
  const baseCanvas = workspace ? workspace.baseCanvas : document.createElement('canvas');
  if (baseCanvas.width !== baseSize.width || baseCanvas.height !== baseSize.height) {
    baseCanvas.width = baseSize.width;
    baseCanvas.height = baseSize.height;
  }
  const baseCtx = baseCanvas.getContext('2d');
  if (!baseCtx) return;

  baseCtx.clearRect(0, 0, baseSize.width, baseSize.height);
  baseCtx.save();
  baseCtx.translate(baseSize.width / 2, baseSize.height / 2);

  // Stabilization crop margin & subtle damped micro-horizon centering for video
  if (isVideoFrame && !skipPixelEffects && video.stabilize > 0) {
    const stabScale = 1 + (video.stabilize / 100) * 0.14;
    const dampX = Math.sin(stabilizeTimeSec * 2.1) * (video.stabilize / 100) * 1.5;
    const dampY = Math.cos(stabilizeTimeSec * 1.7) * (video.stabilize / 100) * 1.5;
    baseCtx.scale(stabScale, stabScale);
    baseCtx.translate(dampX, dampY);
  }

  // Auto-zoom scale to avoid empty corner triangles when straightening
  const straightRad = (transform.straighten * Math.PI) / 180;
  if (Math.abs(transform.straighten) > 0.01) {
    const absCos = Math.abs(Math.cos(straightRad));
    const absSin = Math.abs(Math.sin(straightRad));
    const scaleX = absCos + (baseSize.height / baseSize.width) * absSin;
    const scaleY = absCos + (baseSize.width / baseSize.height) * absSin;
    const fillScale = Math.max(scaleX, scaleY);
    baseCtx.scale(fillScale, fillScale);
    baseCtx.rotate(straightRad);
  }

  if (transform.flipH || transform.flipV) {
    baseCtx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
  }

  if (transform.rotation90 !== 0) {
    baseCtx.rotate((transform.rotation90 * Math.PI) / 180);
  }

  baseCtx.drawImage(source, -srcW / 2, -srcH / 2, srcW, srcH);
  baseCtx.restore();

  // 2. Determine crop region on baseCanvas
  const cropX = applyCrop ? Math.round(transform.crop.x * baseSize.width) : 0;
  const cropY = applyCrop ? Math.round(transform.crop.y * baseSize.height) : 0;
  const cropW = applyCrop
    ? Math.max(16, Math.round(transform.crop.width * baseSize.width))
    : baseSize.width;
  const cropH = applyCrop
    ? Math.max(16, Math.round(transform.crop.height * baseSize.height))
    : baseSize.height;

  const workCanvas = workspace ? workspace.workCanvas : document.createElement('canvas');
  if (workCanvas.width !== cropW || workCanvas.height !== cropH) {
    workCanvas.width = cropW;
    workCanvas.height = cropH;
  }
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) return;

  workCtx.clearRect(0, 0, cropW, cropH);
  workCtx.drawImage(baseCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  // 2b. True 60fps Sub-Frame Temporal Motion Interpolation for smooth video playback & export
  if (isVideoFrame && !skipPixelEffects && video.motionSmoothing > 0 && workspace) {
    const now = performance.now();
    const prevCanvas = workspace.prevFrameCanvas;
    const currCanvas = workspace.currFrameCanvas;
    const timeChanged = Math.abs(stabilizeTimeSec - workspace.lastVideoTimeSec) > 0.0005;

    if (timeChanged) {
      if (workspace.hasCurrFrame && currCanvas.width === cropW && currCanvas.height === cropH) {
        if (prevCanvas.width !== cropW || prevCanvas.height !== cropH) {
          prevCanvas.width = cropW;
          prevCanvas.height = cropH;
        }
        const pCtx = prevCanvas.getContext('2d');
        if (pCtx) {
          pCtx.clearRect(0, 0, cropW, cropH);
          pCtx.drawImage(currCanvas, 0, 0);
          workspace.hasPrevFrame = true;
        }
      }

      if (currCanvas.width !== cropW || currCanvas.height !== cropH) {
        currCanvas.width = cropW;
        currCanvas.height = cropH;
      }
      const cCtx = currCanvas.getContext('2d');
      if (cCtx) {
        cCtx.clearRect(0, 0, cropW, cropH);
        cCtx.drawImage(workCanvas, 0, 0);
        workspace.hasCurrFrame = true;
      }

      if (workspace.lastFrameChangeMs > 0) {
        const dt = now - workspace.lastFrameChangeMs;
        if (dt >= 10 && dt <= 160) {
          workspace.frameIntervalMs = workspace.frameIntervalMs * 0.65 + dt * 0.35;
        }
      }
      workspace.lastVideoTimeSec = stabilizeTimeSec;
      workspace.lastFrameChangeMs = now;
    }

    if (
      workspace.hasPrevFrame &&
      prevCanvas.width === cropW &&
      prevCanvas.height === cropH
    ) {
      const subT = Math.max(
        0,
        Math.min(1, (now - workspace.lastFrameChangeMs) / Math.max(16, workspace.frameIntervalMs))
      );
      const strength = video.motionSmoothing / 100;
      // Smoothly cross-dissolve from previous decoded frame to current frame across the inter-frame window
      const blendAlpha = Math.min(0.85, strength * Math.max(0.06, 0.85 * (1 - subT)));
      workCtx.save();
      workCtx.globalAlpha = blendAlpha;
      workCtx.drawImage(prevCanvas, 0, 0);
      workCtx.restore();
    }
  } else if (workspace) {
    workspace.hasPrevFrame = false;
    workspace.hasCurrFrame = false;
    workspace.lastVideoTimeSec = -1;
  }

  // 3. Apply non-destructive pixel pipeline (Adjustments + Preset + Sharpen + Skin Smooth + Blue Eye)
  if (!skipPixelEffects) {
    const preset = getPresetById(presetId);
    const hasToneOrColor =
      adjustments.exposure !== 0 ||
      adjustments.contrast !== 0 ||
      adjustments.highlights !== 0 ||
      adjustments.shadows !== 0 ||
      adjustments.temperature !== 0 ||
      adjustments.tint !== 0 ||
      adjustments.vibrance !== 0 ||
      adjustments.saturation !== 0 ||
      adjustments.clarity !== 0 ||
      adjustments.sharpen !== 0 ||
      adjustments.denoise !== 0 ||
      adjustments.skinGlow !== 0 ||
      adjustments.autoTouch !== 0 ||
      adjustments.teethWhiten !== 0 ||
      adjustments.lipGlow !== 0 ||
      adjustments.fade !== 0 ||
      adjustments.vignette !== 0 ||
      adjustments.grain !== 0 ||
      Boolean(preset.monochrome) ||
      Boolean(preset.splitTone);

    let activeBodyMask: BodySkinMask | null = null;
    const segmenterReady = isBodySegmenterReady();

    if (hasToneOrColor) {
      const needsBodyMask =
        adjustments.denoise > 0 ||
        adjustments.skinGlow > 0 ||
        adjustments.autoTouch > 0 ||
        adjustments.sharpen > 0 ||
        adjustments.teethWhiten > 0 ||
        adjustments.lipGlow > 0;
      if (needsBodyMask && segmenterReady) {
        if (workspace) {
          if (isVideoFrame) {
            if (
              !workspace.bodySkinMask ||
              Math.abs(stabilizeTimeSec - workspace.maskVideoTimeSec) > 0.0005
            ) {
              const segInput =
                workspace.hasCurrFrame &&
                workspace.currFrameCanvas.width === cropW &&
                workspace.currFrameCanvas.height === cropH
                  ? workspace.currFrameCanvas
                  : workCanvas;
              workspace.bodySkinMask = segmentBodySkin(segInput);
              workspace.maskVideoTimeSec = stabilizeTimeSec;
            }
            activeBodyMask = workspace.bodySkinMask;
          } else {
            const sample = workCtx.getImageData(
              Math.floor(cropW * 0.5),
              Math.floor(cropH * 0.35),
              1,
              1
            ).data;
            const corner = workCtx.getImageData(0, 0, 1, 1).data;
            const key = `${srcW}x${srcH}:${cropX},${cropY},${cropW},${cropH}:${transform.rotation90}:${transform.flipH}:${transform.flipV}:${sample[0]},${sample[1]},${sample[2]}:${corner[0]},${corner[1]}`;
            if (workspace.maskSourceKey !== key || !workspace.bodySkinMask) {
              workspace.bodySkinMask = segmentBodySkin(workCanvas);
              workspace.maskSourceKey = key;
            }
            activeBodyMask = workspace.bodySkinMask;
          }
        } else {
          activeBodyMask = segmentBodySkin(workCanvas);
        }
      }

      applyPixelPipeline(
        workCtx,
        cropW,
        cropH,
        adjustments,
        preset,
        activeBodyMask,
        segmenterReady
      );
    }

    if (adjustments.sharpen > 0) {
      applyGlureyesEffect(
        workCtx,
        cropW,
        cropH,
        adjustments.sharpen,
        activeBodyMask,
        segmenterReady,
        editState.blueEye
      );
    }

    if (adjustments.teethWhiten > 0 || adjustments.lipGlow > 0) {
      applyTeethAndLipBeauty(
        workCtx,
        cropW,
        cropH,
        adjustments.teethWhiten,
        adjustments.lipGlow,
        activeBodyMask,
        segmenterReady
      );
    }

    if (editState.blueEye && editState.blueEye.intensity > 0) {
      applyBlueEyeEffect(workCtx, cropW, cropH, editState.blueEye);
    }

    // 4. Composite Brush Strokes
    if (strokes.length > 0) {
      renderBrushStrokes(
        workCtx,
        cropW,
        cropH,
        strokes,
        workspace ? workspace.strokeCanvas : undefined
      );
    }

    // 5. Render Text Layers
    if (textLayers.length > 0) {
      renderTextLayers(workCtx, cropW, cropH, textLayers);
    }
  }

  // 6. Optional Gallery Mat Frame
  const useFrame =
    includeFrame &&
    applyCrop &&
    !skipPixelEffects &&
    frame.style !== 'none' &&
    frame.thickness > 0;
  const shorterSide = Math.min(cropW, cropH);
  const pad = useFrame ? Math.round(shorterSide * (frame.thickness / 100) * 0.22) : 0;

  const outW = cropW + pad * 2;
  const outH = cropH + pad * 2;
  if (targetCanvas.width !== outW || targetCanvas.height !== outH) {
    targetCanvas.width = outW;
    targetCanvas.height = outH;
  }
  const tCtx = targetCanvas.getContext('2d');
  if (!tCtx) return;

  if (useFrame && frame.style !== 'none') {
    tCtx.fillStyle = FRAME_COLORS[frame.style];
    tCtx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);

    tCtx.strokeStyle =
      frame.style === 'gallery-white' || frame.style === 'warm-paper'
        ? 'rgba(0,0,0,0.08)'
        : 'rgba(255,255,255,0.08)';
    tCtx.lineWidth = Math.max(1, Math.round(shorterSide * 0.0015));
    tCtx.strokeRect(pad - 0.5, pad - 0.5, cropW + 1, cropH + 1);
  } else {
    tCtx.clearRect(0, 0, outW, outH);
  }

  tCtx.drawImage(workCanvas, pad, pad);
}

function applyPixelPipeline(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  adj: EditState['adjustments'],
  preset: PresetDefinition,
  bodySkinMask: BodySkinMask | null,
  segmenterReady: boolean
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const totalPixels = width * height;
  const autoTouch = Math.max(0, Math.min(1, adj.autoTouch / 100));

  // True bilateral beauty filter + slight skin tone smoothing locked strictly to skin mask
  const effectiveSmooth = Math.max(adj.denoise / 100, autoTouch * 0.72);
  const effectiveGlow = Math.max(adj.skinGlow / 100, autoTouch * 0.48);
  if (effectiveSmooth > 0 || effectiveGlow > 0) {
    applyBeautySkinAndBodySmooth(
      data,
      width,
      height,
      effectiveSmooth,
      effectiveGlow,
      bodySkinMask,
      segmenterReady
    );
  }

  const effectiveExposure = adj.exposure + autoTouch * 10;
  const effectiveContrast = adj.contrast + autoTouch * 12;
  const effectiveHighlights = adj.highlights - autoTouch * 14;
  const effectiveShadows = adj.shadows + autoTouch * 28;
  const effectiveTemp = adj.temperature + autoTouch * 5;
  const effectiveVibrance = adj.vibrance + autoTouch * 38;
  const effectiveSat = adj.saturation + autoTouch * 12;
  const effectiveClarity = adj.clarity + autoTouch * 22;
  const effectiveSharpen = adj.sharpen + autoTouch * 26;

  // Optional fast clarity / sharpen luma blur pass
  let blurLuma: Uint8Array | null = null;
  if (effectiveClarity > 0 || effectiveSharpen > 0) {
    blurLuma = computeFastLocalLumaBlur(
      data,
      width,
      height,
      effectiveSharpen > 0 && effectiveClarity === 0 ? 1 : 2
    );
  }

  // Precompute 1D tone LUT for exposure + contrast + fade
  const exposureMul = Math.pow(2, effectiveExposure / 55);
  const contrastFactor =
    effectiveContrast >= 0
      ? 1 + (effectiveContrast / 100) * 1.15
      : 1 + (effectiveContrast / 100) * 0.65;
  const fadeLift = (adj.fade / 100) * 38;
  const toneLut = new Float32Array(256);

  for (let i = 0; i < 256; i++) {
    let v = i * exposureMul;
    v = (v - 128) * contrastFactor + 128;
    if (fadeLift > 0) {
      v = fadeLift + v * (1 - fadeLift / 285);
    }
    toneLut[i] = clamp255(v);
  }

  const tempShift = effectiveTemp * 0.52;
  const tintShift = adj.tint * 0.42;
  const satScale = 1 + effectiveSat / 100;
  const vibranceStrength = effectiveVibrance / 100;
  const hiStrength = effectiveHighlights * 0.85;
  const shStrength = effectiveShadows * 0.9;
  const detailStrength = (effectiveClarity / 100) * 0.68 + (effectiveSharpen / 100) * 0.95;

  const vignetteAmt = adj.vignette / 100;
  const grainAmt = (adj.grain / 100) * 34;

  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const invMaxDistSq = 1 / (halfW * halfW + halfH * halfH);

  const shadowTint = preset.splitTone?.shadowTint;
  const highlightTint = preset.splitTone?.highlightTint;
  const isMono = Boolean(preset.monochrome);

  let seed = 1337;

  for (let idx = 0, p = 0; p < totalPixels; p++, idx += 4) {
    let r = toneLut[data[idx]];
    let g = toneLut[data[idx + 1]];
    let b = toneLut[data[idx + 2]];

    // Highlights & Shadows recovery
    if (hiStrength !== 0 || shStrength !== 0) {
      const lumaNorm = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const hiWeight = lumaNorm * lumaNorm;
      const shWeight = (1 - lumaNorm) * (1 - lumaNorm);
      const delta = hiStrength * hiWeight + shStrength * shWeight;
      r += delta;
      g += delta;
      b += delta;
    }

    let cachedSkinW = -1;
    if (bodySkinMask && (effectiveSmooth > 0 || effectiveGlow > 0 || autoTouch > 0)) {
      const py = (p / width) | 0;
      const px = p - py * width;
      const skinW = sampleMaskArrayBilinear(
        bodySkinMask.data,
        bodySkinMask.width,
        bodySkinMask.height,
        px,
        py,
        width,
        height
      );
      const faceW = sampleMaskArrayBilinear(
        bodySkinMask.faceData,
        bodySkinMask.width,
        bodySkinMask.height,
        px,
        py,
        width,
        height
      );
      const lipKeep = 1 - computeLipProtect(data[idx], data[idx + 1], data[idx + 2], faceW);
      const toneW = computeSkinToneGuard(data[idx], data[idx + 1], data[idx + 2]);
      cachedSkinW = skinW * toneW * lipKeep;
    }

    // Clarity + Sharpening edge boost (keeps eyes, brows, lips, hair, clothes & background 100% sharp)
    if (blurLuma) {
      const rawLuma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      let sharpMask = 1;
      if (cachedSkinW >= 0) {
        sharpMask = Math.max(0.18, 1 - cachedSkinW * 0.82);
      }
      const diff = (rawLuma - blurLuma[p]) * detailStrength * sharpMask;
      r += diff;
      g += diff;
      b += diff;
    }

    // Temperature & Tint
    if (tempShift !== 0 || tintShift !== 0) {
      r += tempShift + tintShift * 0.35;
      g -= tintShift * 0.7;
      b -= tempShift - tintShift * 0.35;
    }

    // Monochrome or Vibrance + Saturation (protect skin from over-saturation during AutoTouch color pop)
    if (isMono) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray;
      g = gray;
      b = gray;
    } else if (vibranceStrength !== 0 || satScale !== 1) {
      const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
      const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
      const avg = (r + g + b) * 0.333333;
      const currentSat = (maxC - minC) / 255;

      const skinSatDamp = autoTouch > 0 && cachedSkinW > 0 ? 1 - cachedSkinW * 0.48 * autoTouch : 1;
      let effectiveScale = 1 + (satScale - 1) * skinSatDamp;
      if (vibranceStrength !== 0) {
        effectiveScale += vibranceStrength * (1 - currentSat) * 0.85 * skinSatDamp;
      }
      if (effectiveScale < 0) effectiveScale = 0;

      r = avg + (r - avg) * effectiveScale;
      g = avg + (g - avg) * effectiveScale;
      b = avg + (b - avg) * effectiveScale;
    }

    // Split-tone preset character
    if (shadowTint && highlightTint && !isMono) {
      const lNorm = clamp255(0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const shW = (1 - lNorm) * (1 - lNorm);
      const hiW = lNorm * lNorm;
      r += shadowTint[0] * shW + highlightTint[0] * hiW;
      g += shadowTint[1] * shW + highlightTint[1] * hiW;
      b += shadowTint[2] * shW + highlightTint[2] * hiW;
    }

    // Vignette
    if (vignetteAmt !== 0) {
      const py = (p / width) | 0;
      const px = p - py * width;
      const dx = px - halfW;
      const dy = py - halfH;
      const distNorm = (dx * dx + dy * dy) * invMaxDistSq;
      const falloff = Math.max(0, distNorm - 0.18) * 1.18;
      if (falloff > 0) {
        if (vignetteAmt > 0) {
          const factor = Math.max(0.15, 1 - vignetteAmt * falloff * 0.9);
          r *= factor;
          g *= factor;
          b *= factor;
        } else {
          const boost = -vignetteAmt * falloff * 145;
          r += boost;
          g += boost;
          b += boost;
        }
      }
    }

    // Organic Film Grain
    if (grainAmt > 0) {
      seed = (seed * 1664525 + 1013904223) | 0;
      const noise = ((seed >> 16) & 0xff) / 255 - 0.5;
      const delta = noise * grainAmt;
      r += delta;
      g += delta;
      b += delta;
    }

    data[idx] = clamp255(r);
    data[idx + 1] = clamp255(g);
    data[idx + 2] = clamp255(b);
  }

  ctx.putImageData(imageData, 0, 0);
}

function sampleMaskArrayBilinear(
  d: Float32Array,
  maskW: number,
  maskH: number,
  px: number,
  py: number,
  imgW: number,
  imgH: number
): number {
  const u = (px / Math.max(1, imgW - 1)) * (maskW - 1);
  const v = (py / Math.max(1, imgH - 1)) * (maskH - 1);
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const x1 = x0 + 1 < maskW ? x0 + 1 : x0;
  const y1 = y0 + 1 < maskH ? y0 + 1 : y0;
  const fx = u - x0;
  const fy = v - y0;

  const w00 = d[y0 * maskW + x0];
  const w10 = d[y0 * maskW + x1];
  const w01 = d[y1 * maskW + x0];
  const w11 = d[y1 * maskW + x1];

  const top = w00 + (w10 - w00) * fx;
  const bot = w01 + (w11 - w01) * fx;
  return top + (bot - top) * fy;
}

function computeSkinToneGuard(r: number, g: number, b: number): number {
  const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
  const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
  const chroma = maxC - minC;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;

  // Reject deep blacks (pupils, eyelashes, dark hair/brows) and colorless eye sclera/teeth
  if (r < 24 || luma < 22) return 0;
  if (luma > 190 && r - b < 6 && chroma < 8) return 0;
  if (chroma < 3) return 0;

  // Reject clearly blue/green irises or cool non-skin regions
  if (b > r * 1.04 || g > r * 1.06) return 0;

  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  if (cb < 68 || cb > 138 || cr < 126 || cr > 184) return 0;

  const lumaWeight = luma < 36 ? (luma - 22) / 14 : 1;
  const satWeight = Math.min(1, (chroma - 2) / 5);
  return lumaWeight * satWeight;
}

function computeLipProtect(r: number, g: number, b: number, faceWeight: number): number {
  // Protects true pink/rose/red lips without suppressing warm, tanned, or sunlit face skin
  if (faceWeight <= 0.2) return 0;
  const rgDiff = r - g;
  const gbDiff = g - b;
  if (rgDiff <= 38 || rgDiff <= gbDiff + 16) return 0;

  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  if (cr <= 163 || cb <= 104) return 0;

  const crScore = Math.min(1, (cr - 163) / 10);
  const redVsOrangeScore = Math.min(1, (rgDiff - gbDiff - 16) / 16);
  return Math.min(0.95, crScore * redVsOrangeScore * Math.min(1, faceWeight * 1.3));
}

function computeTightFallbackSkinWeight(r: number, g: number, b: number): number {
  if (r < 32 || r <= b || r < g * 0.94) return 0;
  const minC = g < b ? g : b;
  if (r - minC < 8) return 0;
  if (r - g > 92) return 0;

  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  if (cb < 76 || cb > 130 || cr < 131 || cr > 177) return 0;

  const expectedCr = 154 - 0.32 * (cb - 106);
  const ridgeDist = Math.abs(cr - expectedCr);
  if (ridgeDist >= 17) return 0;

  const ridgeWeight = ridgeDist <= 9 ? 1 : (17 - ridgeDist) / 8;
  const satWeight = Math.min(1, (r - minC - 8) / 12);
  return ridgeWeight * satWeight;
}

function buildBilateral1DTaps(radius: number): Array<{ d: number; spatialW: number }> {
  const offsets = new Set<number>([0]);
  const denseMax = Math.min(3, radius);
  for (let d = 1; d <= denseMax; d++) {
    offsets.add(d);
    offsets.add(-d);
  }
  const step = Math.max(2, Math.round((radius - denseMax) / 6));
  for (let d = denseMax + step; d < radius; d += step) {
    offsets.add(d);
    offsets.add(-d);
  }
  if (radius > denseMax) {
    offsets.add(radius);
    offsets.add(-radius);
  }

  const spatialSigma = Math.max(3.5, radius * 0.68);
  const invTwoSpatialSq = 1 / (2 * spatialSigma * spatialSigma);
  return Array.from(offsets)
    .sort((a, b) => a - b)
    .map((d) => ({
      d,
      spatialW: Math.exp(-(d * d) * invTwoSpatialSq),
    }));
}

// Real TikTok / IG style beauty filter: 2-pass separable joint masked bilateral filter + micro-texture + creamy tone smoothing
function applyBeautySkinAndBodySmooth(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  smoothStrength: number,
  glowStrength: number,
  bodySkinMask: BodySkinMask | null,
  segmenterReady: boolean
): void {
  let hasAiMask = false;
  if (bodySkinMask) {
    let activeCount = 0;
    const md = bodySkinMask.data;
    for (let k = 0; k < md.length; k += 4) {
      if (md[k] > 0.14) {
        activeCount++;
        if (activeCount >= 4) {
          hasAiMask = true;
          break;
        }
      }
    }
  }

  // If AI segmentation ran and confirmed there is NO person in the photo, leave background 100% untouched
  if (segmenterReady && bodySkinMask && !bodySkinMask.hasPerson && !hasAiMask) {
    return;
  }

  const total = width * height;
  const r0 = new Float32Array(total);
  const g0 = new Float32Array(total);
  const b0 = new Float32Array(total);
  const luma0 = new Float32Array(total);
  const skinMaskFull = new Float32Array(total);

  let meanSumW = 0;
  let meanSumR = 0;
  let meanSumG = 0;
  let meanSumB = 0;

  for (let p = 0, i = 0; p < total; p++, i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    r0[p] = r;
    g0[p] = g;
    b0[p] = b;
    luma0[p] = 0.299 * r + 0.587 * g + 0.114 * b;

    const py = (p / width) | 0;
    const px = p - py * width;
    let sw: number;
    if (hasAiMask && bodySkinMask) {
      const aiW = sampleMaskArrayBilinear(
        bodySkinMask.data,
        bodySkinMask.width,
        bodySkinMask.height,
        px,
        py,
        width,
        height
      );
      if (aiW <= 0.02) {
        skinMaskFull[p] = 0;
        continue;
      }
      const faceW = sampleMaskArrayBilinear(
        bodySkinMask.faceData,
        bodySkinMask.width,
        bodySkinMask.height,
        px,
        py,
        width,
        height
      );
      const toneW = computeSkinToneGuard(r, g, b);
      const lipProtect = computeLipProtect(r, g, b, faceW);
      sw = aiW * toneW * (1 - lipProtect);
    } else {
      sw = computeTightFallbackSkinWeight(r, g, b);
    }
    skinMaskFull[p] = sw;

    if (sw > 0.45) {
      meanSumW += sw;
      meanSumR += r * sw;
      meanSumG += g * sw;
      meanSumB += b * sw;
    }
  }

  const meanSkinR = meanSumW > 0 ? meanSumR / meanSumW : 185;
  const meanSkinG = meanSumW > 0 ? meanSumG / meanSumW : 145;
  const meanSkinB = meanSumW > 0 ? meanSumB / meanSumW : 122;
  const meanSkinLuma = Math.max(1, 0.299 * meanSkinR + 0.587 * meanSkinG + 0.114 * meanSkinB);

  // Crisp beauty bilateral radius (4px..14px) cleans blemishes & pores without fading or blurring 3D facial contours
  const shortSide = Math.min(width, height);
  const effectiveStrength = Math.max(smoothStrength, glowStrength * 0.75);
  const radius = Math.max(4, Math.min(14, Math.round(shortSide * (0.006 + effectiveStrength * 0.011))));
  const taps = buildBilateral1DTaps(radius);

  // Crisp range LUT preserves facial depth, nose bridge, jawline, eyes, brows & lip contours
  const rangeSigma = 16 + effectiveStrength * 18;
  const invTwoRangeSq = 1 / (2 * rangeSigma * rangeSigma);
  const rangeLut = new Float32Array(256);
  for (let d = 0; d < 256; d++) {
    rangeLut[d] = Math.exp(-(d * d) * invTwoRangeSq);
  }

  // Pass 1: Horizontal masked joint bilateral
  const hR = new Float32Array(r0);
  const hG = new Float32Array(g0);
  const hB = new Float32Array(b0);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const p = row + x;
      if (skinMaskFull[p] <= 0.02) continue;

      const cr0 = r0[p];
      const cg0 = g0[p];
      const cb0 = b0[p];
      let sumW = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;

      for (let t = 0; t < taps.length; t++) {
        const tap = taps[t];
        const nx = x + tap.d;
        if (nx < 0 || nx >= width) continue;
        const np = row + nx;
        const nMask = tap.d === 0 ? 1 : skinMaskFull[np];
        if (nMask <= 0.03) continue;

        const dr = Math.abs(r0[np] - cr0);
        const dg = Math.abs(g0[np] - cg0);
        const db = Math.abs(b0[np] - cb0);
        const colorDist = Math.min(255, (dr * 0.34 + dg * 0.46 + db * 0.2) | 0);
        const w = tap.spatialW * rangeLut[colorDist] * nMask;
        if (w <= 0.001) continue;

        sumW += w;
        sumR += r0[np] * w;
        sumG += g0[np] * w;
        sumB += b0[np] * w;
      }

      if (sumW > 0) {
        hR[p] = sumR / sumW;
        hG[p] = sumG / sumW;
        hB[p] = sumB / sumW;
      }
    }
  }

  // Tight edge guard protects eyelashes, eyebrow hairs, nostrils, jawline & lip contours
  const edgeSigma = 34 + smoothStrength * 14;
  const invTwoEdgeSq = 1 / (2 * edgeSigma * edgeSigma);
  const maxSmoothBlend = smoothStrength > 0 ? 0.18 + smoothStrength * 0.68 : 0;
  // Strong natural 1px pore retention keeps skin crisp and real (never faded or plastic)
  const poreRestoreRatio = Math.max(0.22, 0.38 - smoothStrength * 0.14);

  // Pass 2: Vertical masked joint bilateral + natural pore retention + visible skin tone smoothing
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const yUp = y > 0 ? y - 1 : 0;
    const yDn = y + 1 < height ? y + 1 : height - 1;

    for (let x = 0; x < width; x++) {
      const p = row + x;
      const maskWeight = skinMaskFull[p];
      if (maskWeight <= 0.02) continue;

      const xL = x > 0 ? x - 1 : 0;
      const xR = x + 1 < width ? x + 1 : width - 1;

      const centerLuma = luma0[p];
      const gx = luma0[row + xR] - luma0[row + xL];
      const gy = luma0[yDn * width + x] - luma0[yUp * width + x];
      const gradSq = gx * gx + gy * gy;
      const edgeKeep = Math.exp(-gradSq * invTwoEdgeSq);
      if (edgeKeep <= 0.03) continue;

      const cr0 = r0[p];
      const cg0 = g0[p];
      const cb0 = b0[p];

      let sumW = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;

      for (let t = 0; t < taps.length; t++) {
        const tap = taps[t];
        const ny = y + tap.d;
        if (ny < 0 || ny >= height) continue;
        const np = ny * width + x;
        const nMask = tap.d === 0 ? 1 : skinMaskFull[np];
        if (nMask <= 0.03) continue;

        const dr = Math.abs(r0[np] - cr0);
        const dg = Math.abs(g0[np] - cg0);
        const db = Math.abs(b0[np] - cb0);
        const colorDist = Math.min(255, (dr * 0.34 + dg * 0.46 + db * 0.2) | 0);
        const w = tap.spatialW * rangeLut[colorDist] * nMask;
        if (w <= 0.001) continue;

        sumW += w;
        sumR += hR[np] * w;
        sumG += hG[np] * w;
        sumB += hB[np] * w;
      }

      const bilatR = sumW > 0 ? sumR / sumW : hR[p];
      const bilatG = sumW > 0 ? sumG / sumW : hG[p];
      const bilatB = sumW > 0 ? sumB / sumW : hB[p];

      // 3x3 fine pass preserves authentic 1px skin micro-texture (zero fade/blur)
      const fineR =
        (cr0 * 2 + r0[row + xL] + r0[row + xR] + r0[yUp * width + x] + r0[yDn * width + x]) / 6;
      const fineG =
        (cg0 * 2 + g0[row + xL] + g0[row + xR] + g0[yUp * width + x] + g0[yDn * width + x]) / 6;
      const fineB =
        (cb0 * 2 + b0[row + xL] + b0[row + xR] + b0[yUp * width + x] + b0[yDn * width + x]) / 6;

      const poreR = Math.max(-4.5, Math.min(4.5, cr0 - fineR));
      const poreG = Math.max(-4.5, Math.min(4.5, cg0 - fineG));
      const poreB = Math.max(-4.5, Math.min(4.5, cb0 - fineB));

      const baseBlend = Math.min(0.86, maxSmoothBlend * edgeKeep * maskWeight);
      const isValley = bilatR + bilatG + bilatB > cr0 + cg0 + cb0;
      const blend = isValley ? Math.min(0.9, baseBlend * (1 + smoothStrength * 0.08)) : baseBlend;
      const poreGain = poreRestoreRatio * blend;

      let outR = cr0 + (bilatR - cr0) * blend + poreR * poreGain;
      let outG = cg0 + (bilatG - cg0) * blend + poreG * poreGain;
      let outB = cb0 + (bilatB - cb0) * blend + poreB * poreGain;

      // Skin Tone Smooth: visibly evens redness/blotches & harmonizes patchy tones without blurring texture
      const toneEvenStrength = smoothStrength * 0.16 + glowStrength * 0.78;
      if (toneEvenStrength > 0) {
        const outLuma = 0.299 * outR + 0.587 * outG + 0.114 * outB;
        const bilatLuma = 0.299 * bilatR + 0.587 * bilatG + 0.114 * bilatB;
        const lumaDiff = outLuma - bilatLuma;
        // Preserve fine luminance texture while evening patchy tonal spots
        const lumaPreserve = Math.max(0.45, 0.88 - glowStrength * 0.42);
        const targetR = bilatR + lumaDiff * lumaPreserve;
        const targetG = bilatG + lumaDiff * lumaPreserve;
        const targetB = bilatB + lumaDiff * lumaPreserve;
        const toneMix = Math.min(0.82, toneEvenStrength * edgeKeep * maskWeight);

        outR += (targetR - outR) * toneMix;
        outG += (targetG - outG) * toneMix;
        outB += (targetB - outB) * toneMix;

        // Global skin-tone chroma harmonization (turns red/ashy/uneven patches into clean, uniform skin tone)
        if (glowStrength > 0) {
          const curLuma = 0.299 * outR + 0.587 * outG + 0.114 * outB;
          const lumaRatio = curLuma / meanSkinLuma;
          const normSkinR = meanSkinR * lumaRatio;
          const normSkinG = meanSkinG * lumaRatio;
          const normSkinB = meanSkinB * lumaRatio;
          const chromaHarmonize = glowStrength * 0.34 * edgeKeep * maskWeight;

          outR += (normSkinR - outR) * chromaHarmonize;
          outG += (normSkinG - outG) * chromaHarmonize;
          outB += (normSkinB - outB) * chromaHarmonize;

          // Subtle warm luminous healthy radiance in midtones (only when Skin Tone Smooth > 0)
          const midNorm = centerLuma / 255 - 0.5;
          const midWeight = Math.max(0, 1 - midNorm * midNorm * 3.8);
          const toneLift = glowStrength * 7.5 * midWeight * edgeKeep * maskWeight;
          outR += toneLift * 1.08;
          outG += toneLift * 0.96;
          outB += toneLift * 0.84;
        }
      }

      const idx = p * 4;
      data[idx] = clamp255(outR);
      data[idx + 1] = clamp255(outG);
      data[idx + 2] = clamp255(outB);
    }
  }
}

interface EyeTarget {
  cx: number;
  cy: number;
  rPx: number;
}

function detectCatEyeTargetsFromFaceMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bodySkinMask: BodySkinMask | null,
  segmenterReady: boolean,
  blueEye: EditState['blueEye']
): EyeTarget[] {
  const hasCustomEyePos =
    Math.abs(blueEye.leftEye.x - 0.44) > 0.015 ||
    Math.abs(blueEye.leftEye.y - 0.34) > 0.015 ||
    Math.abs(blueEye.rightEye.x - 0.56) > 0.015 ||
    Math.abs(blueEye.rightEye.y - 0.34) > 0.015;

  const customRadius = Math.max(5, Math.round((blueEye.radius / 1000) * Math.min(width, height)));
  if (hasCustomEyePos) {
    return [
      { cx: blueEye.leftEye.x * width, cy: blueEye.leftEye.y * height, rPx: customRadius },
      { cx: blueEye.rightEye.x * width, cy: blueEye.rightEye.y * height, rPx: customRadius },
    ];
  }

  if (segmenterReady && bodySkinMask && !bodySkinMask.hasPerson) {
    return [];
  }

  if (!bodySkinMask) {
    return [
      { cx: blueEye.leftEye.x * width, cy: blueEye.leftEye.y * height, rPx: customRadius },
      { cx: blueEye.rightEye.x * width, cy: blueEye.rightEye.y * height, rPx: customRadius },
    ];
  }

  const mw = bodySkinMask.width;
  const mh = bodySkinMask.height;
  const fd = bodySkinMask.faceData;
  let fx0 = mw;
  let fy0 = mh;
  let fx1 = -1;
  let fy1 = -1;
  let faceCount = 0;

  for (let y = 0; y < mh; y++) {
    const row = y * mw;
    for (let x = 0; x < mw; x++) {
      if (fd[row + x] > 0.28) {
        faceCount++;
        if (x < fx0) fx0 = x;
        if (x > fx1) fx1 = x;
        if (y < fy0) fy0 = y;
        if (y > fy1) fy1 = y;
      }
    }
  }

  if (faceCount < 16 || fx1 <= fx0 + 4 || fy1 <= fy0 + 4) {
    return [];
  }

  const faceLeftX = (fx0 / mw) * width;
  const faceTopY = (fy0 / mh) * height;
  const faceW = ((fx1 - fx0 + 1) / mw) * width;
  const faceH = ((fy1 - fy0 + 1) / mh) * height;
  const faceMidX = faceLeftX + faceW * 0.5;

  const rPx = Math.max(
    4,
    Math.min(Math.round(Math.min(width, height) * 0.048), Math.round(faceW * 0.048))
  );

  // Measure baseline face skin luma so dark/medium/light skin tones all normalize cleanly
  let faceLumaSum = 0;
  let faceLumaCount = 0;
  const lStep = Math.max(2, Math.round(faceW / 28));
  for (
    let sy = Math.max(0, Math.round(faceTopY + faceH * 0.35));
    sy < Math.min(height, Math.round(faceTopY + faceH * 0.72));
    sy += lStep
  ) {
    for (
      let sx = Math.max(0, Math.round(faceLeftX + faceW * 0.2));
      sx < Math.min(width, Math.round(faceLeftX + faceW * 0.8));
      sx += lStep
    ) {
      const fw = sampleMaskArrayBilinear(fd, mw, mh, sx, sy, width, height);
      if (fw > 0.45) {
        const idx = (sy * width + sx) * 4;
        faceLumaSum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        faceLumaCount++;
      }
    }
  }
  const meanFaceLuma = faceLumaCount > 0 ? faceLumaSum / faceLumaCount : 135;

  const pixelLuma = (px: number, py: number): number => {
    const cx = Math.max(0, Math.min(width - 1, px | 0));
    const cy = Math.max(0, Math.min(height - 1, py | 0));
    const idx = (cy * width + cx) * 4;
    return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  };

  const pixelWhiteness = (px: number, py: number): number => {
    const cx = Math.max(0, Math.min(width - 1, px | 0));
    const cy = Math.max(0, Math.min(height - 1, py | 0));
    const idx = (cy * width + cx) * 4;
    const pr = data[idx];
    const pg = data[idx + 1];
    const pb = data[idx + 2];
    const pl = 0.299 * pr + 0.587 * pg + 0.114 * pb;
    const chroma = Math.max(pr, pg, pb) - Math.min(pr, pg, pb);
    return pl - chroma * 0.75;
  };

  interface EyeCand {
    x: number;
    y: number;
    score: number;
  }

  const findSideCandidates = (xStartRatio: number, xEndRatio: number): EyeCand[] => {
    const x0 = Math.max(rPx + 2, Math.round(faceLeftX + faceW * xStartRatio));
    const x1 = Math.min(width - rPx - 2, Math.round(faceLeftX + faceW * xEndRatio));
    const y0 = Math.max(rPx + 2, Math.round(faceTopY + faceH * 0.14));
    const y1 = Math.min(height - rPx - 2, Math.round(faceTopY + faceH * 0.52));
    const step = Math.max(1, Math.round(faceW / 72));
    const coreOffset = Math.max(1, Math.round(rPx * 0.36));
    const sideOffset = Math.max(3, Math.round(rPx * 1.18));
    const vertOffset = Math.max(3, Math.round(rPx * 1.08));

    const cands: EyeCand[] = [];
    for (let y = y0; y <= y1; y += step) {
      for (let x = x0; x <= x1; x += step) {
        const fw = sampleMaskArrayBilinear(fd, mw, mh, x, y, width, height);
        if (fw < 0.22) continue;

        const coreLuma =
          (pixelLuma(x, y) * 2 +
            pixelLuma(x - coreOffset, y) +
            pixelLuma(x + coreOffset, y) +
            pixelLuma(x, y - coreOffset) +
            pixelLuma(x, y + coreOffset)) /
          6;
        if (coreLuma > meanFaceLuma * 0.96 && coreLuma > 125) continue;

        const sideBright = Math.max(
          pixelWhiteness(x - sideOffset, y),
          pixelWhiteness(x + sideOffset, y)
        );
        const sideContrast =
          (pixelLuma(x - sideOffset, y) + pixelLuma(x + sideOffset, y)) * 0.5 - coreLuma;
        const vertContrast =
          (pixelLuma(x, y - vertOffset) + pixelLuma(x, y + vertOffset)) * 0.5 - coreLuma;
        const skinDarkness = meanFaceLuma - coreLuma;

        // Avoid nose/nostrils (too close to center and lower) and upper hairline edges
        const yNorm = (y - faceTopY) / Math.max(1, faceH);
        const xMidDist = Math.abs(x - faceMidX) / Math.max(1, faceW);
        const centerPenalty = yNorm > 0.42 && xMidDist < 0.12 ? 32 : 0;
        const browPenalty = yNorm < 0.21 && sideContrast < 12 ? 14 : 0;

        const score =
          skinDarkness * 0.75 +
          Math.max(0, sideContrast) * 0.95 +
          Math.max(0, vertContrast) * 0.65 +
          Math.max(0, sideBright - coreLuma) * 0.45 -
          centerPenalty -
          browPenalty;

        cands.push({ x, y, score });
      }
    }
    cands.sort((a, b) => b.score - a.score);
    return cands.slice(0, 10);
  };

  const leftCands = findSideCandidates(0.14, 0.45);
  const rightCands = findSideCandidates(0.55, 0.86);

  let bestLeft: EyeCand | null = leftCands[0] || null;
  let bestRight: EyeCand | null = rightCands[0] || null;

  if (leftCands.length > 0 && rightCands.length > 0) {
    let bestPairScore = -Infinity;
    for (const lc of leftCands) {
      for (const rc of rightCands) {
        if (rc.x - lc.x < faceW * 0.2) continue;
        const yDiff = Math.abs(lc.y - rc.y);
        if (yDiff > faceH * 0.14) continue;
        const symOffset = Math.abs((lc.x + rc.x) * 0.5 - faceMidX);
        const pairScore = lc.score + rc.score - yDiff * 2.2 - symOffset * 0.55;
        if (pairScore > bestPairScore) {
          bestPairScore = pairScore;
          bestLeft = lc;
          bestRight = rc;
        }
      }
    }
  }

  const refineIrisGeometry = (rawCx: number, rawCy: number): EyeTarget => {
    // 1. Pixel-level search in a tight window to lock onto exact iris center
    const win = Math.max(3, Math.round(rPx * 0.55));
    let bestX = rawCx;
    let bestY = rawCy;
    let bestScore = -Infinity;
    for (let y = Math.max(2, Math.round(rawCy - win)); y <= Math.min(height - 3, Math.round(rawCy + win)); y++) {
      for (let x = Math.max(2, Math.round(rawCx - win)); x <= Math.min(width - 3, Math.round(rawCx + win)); x++) {
        const l0 = pixelLuma(x, y);
        const lSides = (pixelLuma(x - rPx, y) + pixelLuma(x + rPx, y)) * 0.5;
        const lVert = (pixelLuma(x, y - Math.round(rPx * 0.85)) + pixelLuma(x, y + Math.round(rPx * 0.85))) * 0.5;
        const s = (meanFaceLuma - l0) * 0.8 + (lSides - l0) * 0.9 + (lVert - l0) * 0.6;
        if (s > bestScore) {
          bestScore = s;
          bestX = x;
          bestY = y;
        }
      }
    }

    // 2. Measure horizontal iris-to-sclera span so radius fits the real eye
    const centerLuma = pixelLuma(bestX, bestY);
    const edgeThresh = Math.min(meanFaceLuma * 0.92, centerLuma + 26);
    const maxScan = Math.round(rPx * 1.25);
    let leftDist = rPx;
    for (let d = 2; d <= maxScan; d++) {
      if (pixelLuma(bestX - d, bestY) > edgeThresh) {
        leftDist = d;
        break;
      }
    }
    let rightDist = rPx;
    for (let d = 2; d <= maxScan; d++) {
      if (pixelLuma(bestX + d, bestY) > edgeThresh) {
        rightDist = d;
        break;
      }
    }
    const fittedR = Math.max(
      4,
      Math.round(Math.max(rPx * 0.68, Math.min(rPx * 1.05, (leftDist + rightDist) * 0.5)))
    );

    return { cx: bestX, cy: bestY, rPx: fittedR };
  };

  const fallbackLeft: EyeTarget = {
    cx: faceLeftX + faceW * 0.31,
    cy: faceTopY + faceH * 0.31,
    rPx,
  };
  const fallbackRight: EyeTarget = {
    cx: faceLeftX + faceW * 0.69,
    cy: faceTopY + faceH * 0.31,
    rPx,
  };

  return [
    bestLeft ? refineIrisGeometry(bestLeft.x, bestLeft.y) : fallbackLeft,
    bestRight ? refineIrisGeometry(bestRight.x, bestRight.y) : fallbackRight,
  ];
}

function applyGlureyesEffect(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  glureyesValue: number,
  bodySkinMask: BodySkinMask | null,
  segmenterReady: boolean,
  blueEye: EditState['blueEye']
): void {
  const intensity = Math.max(0, Math.min(1, glureyesValue / 100));
  if (intensity <= 0) return;

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const eyes = detectCatEyeTargetsFromFaceMask(
    data,
    width,
    height,
    bodySkinMask,
    segmenterReady,
    blueEye
  );
  if (eyes.length === 0) return;

  for (const eye of eyes) {
    const { cx, cy, rPx } = eye;
    const rx = rPx;
    const upRy = Math.max(3, rPx * 0.72);
    const downRy = Math.max(3, rPx * 0.86);

    const minX = Math.max(0, Math.floor(cx - rx));
    const maxX = Math.min(width - 1, Math.ceil(cx + rx));
    const minY = Math.max(0, Math.floor(cy - upRy));
    const maxY = Math.min(height - 1, Math.ceil(cy + downRy));

    // Measure average iris luma so original photo texture & catchlight depth are preserved
    let irisLumaSum = 0;
    let irisLumaCount = 0;
    for (let sy = minY; sy <= maxY; sy++) {
      const sdy = sy - cy;
      const snY = sdy / (sdy < 0 ? upRy : downRy);
      for (let sx = minX; sx <= maxX; sx++) {
        const snX = (sx - cx) / rx;
        const ed = snX * snX + snY * snY;
        if (ed >= 0.72) continue;
        const sidx = (sy * width + sx) * 4;
        const sl = 0.299 * data[sidx] + 0.587 * data[sidx + 1] + 0.114 * data[sidx + 2];
        if (sl < 120) {
          irisLumaSum += sl;
          irisLumaCount++;
        }
      }
    }
    const avgIrisLuma = irisLumaCount > 0 ? irisLumaSum / irisLumaCount : 45;

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const ny = dy / (dy < 0 ? upRy : downRy);
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const nx = dx / rx;
        const ellipDist = Math.sqrt(nx * nx + ny * ny);
        if (ellipDist >= 1) continue;

        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);

        // Preserve bright corneal catchlights & white sclera completely
        if (luma >= 152) continue;
        const catchlightKeep = luma > 116 ? (152 - luma) / 36 : 1;
        const darkEyeMask = luma <= 86 ? 1 : Math.max(0, (132 - luma) / 46);
        const scleraKeep = chroma < 22 && luma > 102 ? Math.max(0, (124 - luma) / 22) : 1;

        // Protect eyelids and eyelashes
        const skinGuard = computeSkinToneGuard(r, g, b);
        const lidProtect =
          skinGuard > 0.42 && luma > 66
            ? Math.max(0, 1 - ((luma - 66) / 34) * skinGuard * (0.5 + ellipDist * 0.8))
            : 1;
        const topLashFade = ny < -0.58 ? Math.max(0, (1 + ny) / 0.42) : 1;

        // Natural soft dark pupil in center (keeps eye looking real instead of a flat painted sticker)
        const pupilFade =
          ellipDist < 0.21 ? 0 : ellipDist < 0.33 ? (ellipDist - 0.21) / 0.12 : 1;
        const outerFeather = ellipDist > 0.72 ? Math.max(0, (1 - ellipDist) / 0.28) : 1;

        const mix = Math.min(
          0.86,
          intensity *
            0.92 *
            pupilFade *
            outerFeather *
            darkEyeMask *
            catchlightKeep *
            scleraKeep *
            lidProtect *
            topLashFade
        );
        if (mix <= 0.01) continue;

        // Real 3D iris anatomy: upper-eyelid shadow + fine radial fibers + golden-white tone + natural limbal rim
        const lidShadow = ny < -0.08 ? Math.max(0.62, 1 + ny * 0.42) : 1.02;
        const angle = Math.atan2(dy, dx);
        const fiber =
          0.91 +
          0.07 * Math.sin(angle * 28 + ellipDist * 7) +
          0.04 * Math.cos(angle * 46 - ellipDist * 4);
        const texDetail = Math.max(-14, Math.min(18, (luma - avgIrisLuma) * 0.42));

        // Inner golden-white (#F4EAE0 / #F2E6B4) -> mid champagne gold (#E0C274) -> soft natural limbal ring
        const innerGoldWhite = Math.max(0, 1 - Math.max(0, ellipDist - 0.24) / 0.48);
        const limbalT = ellipDist > 0.76 ? Math.min(1, (ellipDist - 0.76) / 0.22) : 0;

        let targetR = (224 + innerGoldWhite * 20) * (1 - limbalT * 0.48);
        let targetG = (196 + innerGoldWhite * 34) * (1 - limbalT * 0.50);
        let targetB = (118 + innerGoldWhite * 62) * (1 - limbalT * 0.44);

        targetR = targetR * lidShadow * fiber + texDetail;
        targetG = targetG * lidShadow * fiber + texDetail;
        targetB = targetB * lidShadow * fiber + texDetail;

        data[idx] = clamp255(r + (targetR - r) * mix);
        data[idx + 1] = clamp255(g + (targetG - g) * mix);
        data[idx + 2] = clamp255(b + (targetB - b) * mix);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

function applyTeethAndLipBeauty(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  teethPercent: number,
  lipPercent: number,
  bodySkinMask: BodySkinMask | null,
  segmenterReady: boolean
): void {
  const teethStrength = Math.max(0, Math.min(1, teethPercent / 100));
  const lipStrength = Math.max(0, Math.min(1, lipPercent / 100));
  if (teethStrength <= 0 && lipStrength <= 0) return;
  if (segmenterReady && bodySkinMask && !bodySkinMask.hasPerson) return;

  let faceLeftX = width * 0.25;
  let faceTopY = height * 0.14;
  let faceW = width * 0.5;
  let faceH = height * 0.54;

  if (bodySkinMask) {
    const mw = bodySkinMask.width;
    const mh = bodySkinMask.height;
    const fd = bodySkinMask.faceData;
    let fx0 = mw;
    let fy0 = mh;
    let fx1 = -1;
    let fy1 = -1;
    let count = 0;

    for (let y = 0; y < mh; y++) {
      const row = y * mw;
      for (let x = 0; x < mw; x++) {
        if (fd[row + x] > 0.28) {
          count++;
          if (x < fx0) fx0 = x;
          if (x > fx1) fx1 = x;
          if (y < fy0) fy0 = y;
          if (y > fy1) fy1 = y;
        }
      }
    }

    if (count < 16 || fx1 <= fx0 + 4 || fy1 <= fy0 + 4) {
      if (segmenterReady) return;
    } else {
      faceLeftX = (fx0 / mw) * width;
      faceTopY = (fy0 / mh) * height;
      faceW = ((fx1 - fx0 + 1) / mw) * width;
      faceH = ((fy1 - fy0 + 1) / mh) * height;
    }
  }

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Lower-face mouth search region
  const searchX0 = Math.max(0, Math.floor(faceLeftX + faceW * 0.22));
  const searchX1 = Math.min(width - 1, Math.ceil(faceLeftX + faceW * 0.78));
  const searchY0 = Math.max(0, Math.floor(faceTopY + faceH * 0.55));
  const searchY1 = Math.min(height - 1, Math.ceil(faceTopY + faceH * 0.90));

  let sumX = 0;
  let sumY = 0;
  let sumW = 0;
  let minLipX = searchX1;
  let maxLipX = searchX0;
  let minLipY = searchY1;
  let maxLipY = searchY0;

  const isLipPixelScore = (r: number, g: number, b: number): number => {
    const rgDiff = r - g;
    const rbDiff = r - b;
    if (rgDiff < 18 || rbDiff < 12) return 0;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma < 32 || luma > 235) return 0;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    if (cr < 150) return 0;
    const crScore = Math.min(1, (cr - 150) / 16);
    const rgScore = Math.min(1, (rgDiff - 18) / 22);
    return crScore * rgScore;
  };

  for (let y = searchY0; y <= searchY1; y += 2) {
    for (let x = searchX0; x <= searchX1; x += 2) {
      const idx = (y * width + x) * 4;
      const score = isLipPixelScore(data[idx], data[idx + 1], data[idx + 2]);
      if (score > 0.22) {
        sumX += x * score;
        sumY += y * score;
        sumW += score;
        if (x < minLipX) minLipX = x;
        if (x > maxLipX) maxLipX = x;
        if (y < minLipY) minLipY = y;
        if (y > maxLipY) maxLipY = y;
      }
    }
  }

  const lipCx = sumW > 6 ? sumX / sumW : faceLeftX + faceW * 0.5;
  const lipCy = sumW > 6 ? sumY / sumW : faceTopY + faceH * 0.72;
  const mouthRx = Math.max(
    faceW * 0.15,
    sumW > 6 ? Math.min(faceW * 0.24, (maxLipX - minLipX) * 0.65) : faceW * 0.17
  );
  const mouthRy = Math.max(
    faceH * 0.08,
    sumW > 6 ? Math.min(faceH * 0.15, (maxLipY - minLipY) * 0.75) : faceH * 0.095
  );

  const mX0 = Math.max(0, Math.floor(lipCx - mouthRx));
  const mX1 = Math.min(width - 1, Math.ceil(lipCx + mouthRx));
  const mY0 = Math.max(0, Math.floor(lipCy - mouthRy));
  const mY1 = Math.min(height - 1, Math.ceil(lipCy + mouthRy));

  // Column check: confirms bright pixels sit between upper & lower lip boundaries (for teeth whitening)
  const hasColumnLipTop = new Uint8Array(mX1 - mX0 + 1);
  const hasColumnLipBot = new Uint8Array(mX1 - mX0 + 1);
  if (teethStrength > 0) {
    for (let x = mX0; x <= mX1; x++) {
      let seenTop = 0;
      let seenBot = 0;
      for (let y = mY0; y <= mY1; y++) {
        const idx = (y * width + x) * 4;
        if (isLipPixelScore(data[idx], data[idx + 1], data[idx + 2]) > 0.14) {
          if (y <= lipCy + mouthRy * 0.15) seenTop = 1;
          if (y >= lipCy - mouthRy * 0.15) seenBot = 1;
        }
      }
      hasColumnLipTop[x - mX0] = seenTop;
      hasColumnLipBot[x - mX0] = seenBot;
    }
  }

  for (let y = mY0; y <= mY1; y++) {
    const ny = (y - lipCy) / Math.max(1, mouthRy);
    for (let x = mX0; x <= mX1; x++) {
      const nx = (x - lipCx) / Math.max(1, mouthRx);
      const distSq = nx * nx + ny * ny;
      if (distSq >= 1) continue;

      const idx = (y * width + x) * 4;
      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      // 1. Lip Glow (healthy rose-berry lip tint + subtle satin lower-lip sheen)
      if (lipStrength > 0) {
        const lipScore = isLipPixelScore(r, g, b);
        if (lipScore > 0.04) {
          const spatial = Math.max(0, 1 - distSq);
          const sheenBand =
            ny > 0.05 && ny < 0.65 && luma > 95 && luma < 205
              ? Math.max(0, 1 - Math.abs(ny - 0.32) / 0.33) * (1 - Math.abs(nx) * 0.65)
              : 0;
          const sheenLift = sheenBand * lipStrength * 14;
          const mix = Math.min(0.68, lipStrength * lipScore * Math.min(1, spatial * 1.4) * 0.72);

          const targetR = clamp255(r * 1.08 + 20 + sheenLift);
          const targetG = clamp255(g * 0.88 + 4 + sheenLift * 0.72);
          const targetB = clamp255(b * 0.94 + 14 + sheenLift * 0.78);

          r = r + (targetR - r) * mix;
          g = g + (targetG - g) * mix;
          b = b + (targetB - b) * mix;
        }
      }

      // 2. Teeth Whitening (strictly inside inner mouth opening)
      if (teethStrength > 0) {
        const colIdx = x - mX0;
        const innerMouthX = nx / 0.78;
        const innerMouthY = ny / 0.62;
        const innerSq = innerMouthX * innerMouthX + innerMouthY * innerMouthY;
        const insideLipSpan =
          (hasColumnLipTop[colIdx] && hasColumnLipBot[colIdx]) || sumW <= 6;

        if (innerSq < 1 && insideLipSpan && luma > 105) {
          const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          const rgDiff = r - g;
          const rbDiff = r - b;
          // Exclude pink/red gums & lips (cr high or r-g large) and exclude strong warm skin
          if (cr < 145 && rgDiff < 20 && rbDiff > -8 && rbDiff < 55) {
            const neutralScore = Math.min(1, (145 - cr) / 14) * Math.min(1, (luma - 105) / 28);
            const spatialTeeth = Math.max(0, 1 - innerSq);
            const mix = Math.min(0.78, teethStrength * neutralScore * Math.min(1, spatialTeeth * 1.5) * 0.82);

            const cleanGray = Math.min(248, luma + teethStrength * 18);
            const targetR = cleanGray + (r - cleanGray) * 0.25;
            const targetG = cleanGray + (g - cleanGray) * 0.28;
            const targetB = cleanGray + (b - cleanGray) * 0.22 + teethStrength * 4;

            r = r + (targetR - r) * mix;
            g = g + (targetG - g) * mix;
            b = b + (targetB - b) * mix;
          }
        }
      }

      data[idx] = clamp255(r);
      data[idx + 1] = clamp255(g);
      data[idx + 2] = clamp255(b);
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

const BLUE_EYE_SHADES: Record<EditState['blueEye']['shade'], [number, number, number]> = {
  sky: [46, 158, 250],
  ocean: [24, 118, 228],
  sapphire: [34, 84, 218],
  ice: [108, 204, 252],
};

function applyBlueEyeEffect(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  blueEye: EditState['blueEye']
): void {
  const intensity = blueEye.intensity / 100;
  if (intensity <= 0) return;

  const rPx = Math.max(5, Math.round((blueEye.radius / 1000) * Math.min(width, height)));
  const [tR, tG, tB] = BLUE_EYE_SHADES[blueEye.shade];
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  const eyes = [blueEye.leftEye, blueEye.rightEye];
  for (const eye of eyes) {
    const cx = eye.x * width;
    const cy = eye.y * height;

    const minX = Math.max(0, Math.floor(cx - rPx));
    const maxX = Math.min(width - 1, Math.ceil(cx + rPx));
    const minY = Math.max(0, Math.floor(cy - rPx));
    const maxY = Math.min(height - 1, Math.ceil(cy + rPx));

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist >= rPx) continue;

        const normDist = dist / rPx;
        // Keep central pupil dark and feather the outer limbal ring
        const pupilFade = normDist < 0.25 ? 0 : normDist < 0.36 ? (normDist - 0.25) / 0.11 : 1;
        const outerFade = normDist > 0.7 ? Math.max(0, (1 - normDist) / 0.3) : 1;
        const radialWeight = pupilFade * outerFade;
        if (radialWeight <= 0.01) continue;

        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        // Preserve bright specular catchlights/white sclera and deep dark lashes
        if (luma > 205 || luma < 14) continue;
        const lumaProtect =
          luma > 165 ? (205 - luma) / 40 : luma < 32 ? (luma - 14) / 18 : 1;

        const mix = Math.min(0.88, intensity * radialWeight * lumaProtect * 0.85);
        // Scale target blue by iris texture luminance so fibers and sparkle remain realistic
        const irisBrightness = Math.max(0.45, Math.min(1.28, (luma / 110) * 0.92 + 0.22));
        const targetR = tR * irisBrightness;
        const targetG = tG * irisBrightness;
        const targetB = tB * irisBrightness;

        data[idx] = clamp255(r + (targetR - r) * mix);
        data[idx + 1] = clamp255(g + (targetG - g) * mix);
        data[idx + 2] = clamp255(b + (targetB - b) * mix);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

function computeFastLocalLumaBlur(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius: 1 | 2
): Uint8Array {
  const luma = new Uint8Array(width * height);
  for (let i = 0, p = 0; p < luma.length; p++, i += 4) {
    luma[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
  }

  const temp = new Uint8Array(width * height);
  if (radius === 1) {
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const x0 = x > 0 ? x - 1 : 0;
        const x2 = x + 1 < width ? x + 1 : width - 1;
        temp[row + x] = ((luma[row + x0] + luma[row + x] + luma[row + x2]) / 3) | 0;
      }
    }
    const out = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const y0 = (y > 0 ? y - 1 : 0) * width;
      const y1 = y * width;
      const y2 = (y + 1 < height ? y + 1 : height - 1) * width;
      for (let x = 0; x < width; x++) {
        out[y1 + x] = ((temp[y0 + x] + temp[y1 + x] + temp[y2 + x]) / 3) | 0;
      }
    }
    return out;
  }

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const x0 = x > 1 ? x - 2 : 0;
      const x1 = x > 0 ? x - 1 : 0;
      const x3 = x + 1 < width ? x + 1 : width - 1;
      const x4 = x + 2 < width ? x + 2 : width - 1;
      temp[row + x] =
        ((luma[row + x0] + luma[row + x1] + luma[row + x] + luma[row + x3] + luma[row + x4]) /
          5) |
        0;
    }
  }

  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = (y > 1 ? y - 2 : 0) * width;
    const y1 = (y > 0 ? y - 1 : 0) * width;
    const y2 = y * width;
    const y3 = (y + 1 < height ? y + 1 : height - 1) * width;
    const y4 = (y + 2 < height ? y + 2 : height - 1) * width;
    for (let x = 0; x < width; x++) {
      out[y2 + x] =
        ((temp[y0 + x] + temp[y1 + x] + temp[y2 + x] + temp[y3 + x] + temp[y4 + x]) / 5) | 0;
    }
  }

  return out;
}

function renderBrushStrokes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: BrushStroke[],
  reusableCanvas?: HTMLCanvasElement
): void {
  const strokeCanvas = reusableCanvas || document.createElement('canvas');
  if (strokeCanvas.width !== width || strokeCanvas.height !== height) {
    strokeCanvas.width = width;
    strokeCanvas.height = height;
  }
  const sCtx = strokeCanvas.getContext('2d');
  if (!sCtx) return;

  sCtx.clearRect(0, 0, width, height);
  const scaleRef = Math.min(width, height) / 1000;

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;

    sCtx.save();
    sCtx.lineCap = 'round';
    sCtx.lineJoin = 'round';
    sCtx.lineWidth = Math.max(1, stroke.size * scaleRef);

    if (stroke.mode === 'erase') {
      sCtx.globalCompositeOperation = 'destination-out';
      sCtx.globalAlpha = 1;
      sCtx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      sCtx.globalCompositeOperation = 'source-over';
      sCtx.globalAlpha = stroke.opacity;
      sCtx.strokeStyle = stroke.color;
    }

    sCtx.beginPath();
    const first = stroke.points[0];
    sCtx.moveTo(first.x * width, first.y * height);

    if (stroke.points.length === 1) {
      sCtx.lineTo(first.x * width + 0.01, first.y * height + 0.01);
    } else {
      for (let i = 1; i < stroke.points.length; i++) {
        const pt = stroke.points[i];
        sCtx.lineTo(pt.x * width, pt.y * height);
      }
    }
    sCtx.stroke();
    sCtx.restore();
  }

  ctx.drawImage(strokeCanvas, 0, 0);
}

function renderTextLayers(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layers: TextLayer[]
): void {
  const scaleRef = Math.min(width, height) / 1000;

  for (const layer of layers) {
    if (!layer.text.trim()) continue;
    ctx.save();
    const pxSize = Math.max(12, Math.round(layer.fontSize * scaleRef));
    const fontStack =
      layer.fontFamily === 'serif'
        ? '"Playfair Display", Georgia, serif'
        : layer.fontFamily === 'mono'
        ? '"JetBrains Mono", monospace'
        : '"Plus Jakarta Sans", sans-serif';

    ctx.font = `${layer.fontWeight} ${pxSize}px ${fontStack}`;
    ctx.fillStyle = layer.color;
    ctx.globalAlpha = layer.opacity;
    ctx.textAlign = layer.align;
    ctx.textBaseline = 'middle';

    if (layer.letterSpacing !== 0 && 'letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${
        layer.letterSpacing * scaleRef
      }px`;
    }

    if (layer.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = Math.max(4, pxSize * 0.25);
      ctx.shadowOffsetY = Math.max(1, pxSize * 0.06);
    }

    const lines = layer.text.split('\n');
    const lineHeight = pxSize * 1.2;
    const totalH = lines.length * lineHeight;
    const startY = layer.y * height - totalH / 2 + lineHeight / 2;
    const posX = layer.x * width;

    lines.forEach((line, idx) => {
      ctx.fillText(line, posX, startY + idx * lineHeight);
    });

    ctx.restore();
  }
}

export function computeHistogram(canvas: HTMLCanvasElement): HistogramData {
  const bins = 64;
  const r = new Array<number>(bins).fill(0);
  const g = new Array<number>(bins).fill(0);
  const b = new Array<number>(bins).fill(0);
  const luma = new Array<number>(bins).fill(0);

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) {
    return { r, g, b, luma, maxCount: 1 };
  }

  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const totalPixels = canvas.width * canvas.height;
  const stride = Math.max(1, Math.floor(totalPixels / 18000));
  const step = stride * 4;

  for (let i = 0; i < data.length; i += step) {
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    const lv = (0.299 * rv + 0.587 * gv + 0.114 * bv) | 0;

    r[rv >> 2]++;
    g[gv >> 2]++;
    b[bv >> 2]++;
    luma[lv >> 2]++;
  }

  let maxCount = 1;
  for (let i = 1; i < bins - 1; i++) {
    maxCount = Math.max(maxCount, r[i], g[i], b[i], luma[i]);
  }
  maxCount = Math.max(maxCount, r[0] * 0.5, g[0] * 0.5, b[0] * 0.5, luma[0] * 0.5);

  return { r, g, b, luma, maxCount };
}

// Synthesize a real playable sample video clip from a high-res photo with smooth cinematic camera pan
export async function generateSampleVideoClip(imageUrl: string): Promise<string> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load image for sample clip'));
    img.src = imageUrl;
  });

  const width = 960;
  const height = 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const durationMs = 3000;
  const start = performance.now();

  return new Promise<string>((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      resolve(URL.createObjectURL(blob));
    };

    recorder.start(100);

    const drawFrame = () => {
      const elapsed = performance.now() - start;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth ease-in-out cinematic pan & slow push-in
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const scale = 1.04 + ease * 0.08;
      const panX = (ease - 0.5) * 44;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2 + panX, height / 2);
      ctx.scale(scale, scale);

      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const canvasAspect = width / height;
      let drawW = width;
      let drawH = height;
      if (imgAspect > canvasAspect) {
        drawH = height;
        drawW = height * imgAspect;
      } else {
        drawW = width;
        drawH = width / imgAspect;
      }
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      if (elapsed < durationMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(drawFrame);
  });
}
