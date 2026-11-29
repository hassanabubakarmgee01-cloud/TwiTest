import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';

export interface BodySkinMask {
  width: number;
  height: number;
  data: Float32Array;
  faceData: Float32Array;
  hairData: Float32Array;
  personData: Float32Array;
  hasPerson: boolean;
}

interface LabelIndices {
  background: number;
  hair: number;
  bodySkin: number;
  faceSkin: number;
  clothes: number;
  others: number;
}

let segmenterInstance: ImageSegmenter | null = null;
let segmenterPromise: Promise<boolean> | null = null;
let segmenterFailed = false;
let labelIndices: LabelIndices = {
  background: 0,
  hair: 1,
  bodySkin: 2,
  faceSkin: 3,
  clothes: 4,
  others: 5,
};

let segInputCanvas: HTMLCanvasElement | null = null;

function resolveLabelIndices(labels: string[]): LabelIndices {
  if (!labels || labels.length === 0) {
    return { background: 0, hair: 1, bodySkin: 2, faceSkin: 3, clothes: 4, others: 5 };
  }
  const findIdx = (needle: string, fallback: number): number => {
    const idx = labels.findIndex((l) => l.toLowerCase().includes(needle));
    return idx >= 0 ? idx : fallback;
  };
  return {
    background: findIdx('background', 0),
    hair: findIdx('hair', 1),
    bodySkin: findIdx('body', 2),
    faceSkin: findIdx('face', 3),
    clothes: findIdx('cloth', 4),
    others: findIdx('other', 5),
  };
}

export function isBodySegmenterReady(): boolean {
  return segmenterInstance !== null;
}

export async function preloadBodySegmenter(): Promise<boolean> {
  if (segmenterInstance) return true;
  if (segmenterFailed) return false;
  if (segmenterPromise) return segmenterPromise;

  segmenterPromise = (async () => {
    const origConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      const first = args[0];
      if (
        typeof first === 'string' &&
        (first.includes('TensorFlow Lite XNNPACK delegate') ||
          first.includes('All log messages before absl::InitializeLog'))
      ) {
        return;
      }
      origConsoleError.apply(console, args);
    };

    try {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      const baseModelPath = '/mediapipe/models/selfie_multiclass_256x256.tflite';

      // CPU delegate returns deterministic top-down Float32Array masks without WebGL readPixels artifacts
      segmenterInstance = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: baseModelPath,
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });

      labelIndices = resolveLabelIndices(segmenterInstance.getLabels());
      return true;
    } catch {
      segmenterFailed = true;
      return false;
    } finally {
      console.error = origConsoleError;
    }
  })();

  return segmenterPromise;
}

/**
 * Segments strictly human body-skin and face-skin pixels while locking out
 * background, hair, clothes, and accessories (glasses/hats/jewelry).
 * Never dilates into the background so background details stay 100% unchanged.
 */
export function segmentBodySkin(sourceCanvas: HTMLCanvasElement): BodySkinMask | null {
  if (!segmenterInstance || !sourceCanvas.width || !sourceCanvas.height) {
    return null;
  }

  if (!segInputCanvas) {
    segInputCanvas = document.createElement('canvas');
    segInputCanvas.width = 256;
    segInputCanvas.height = 256;
  }
  const sCtx = segInputCanvas.getContext('2d');
  if (!sCtx) return null;

  sCtx.clearRect(0, 0, 256, 256);
  sCtx.drawImage(sourceCanvas, 0, 0, 256, 256);

  let result: ReturnType<ImageSegmenter['segment']> | null = null;
  try {
    result = segmenterInstance.segment(segInputCanvas);
    const masks = result.confidenceMasks;
    if (!masks || masks.length < 4) {
      return null;
    }

    const bgMask = masks[labelIndices.background]?.getAsFloat32Array();
    const hairMask = masks[labelIndices.hair]?.getAsFloat32Array();
    const bodyMask = masks[labelIndices.bodySkin]?.getAsFloat32Array();
    const faceMask = masks[labelIndices.faceSkin]?.getAsFloat32Array();
    const clothesMask = masks[labelIndices.clothes]?.getAsFloat32Array();
    const othersMask = masks[labelIndices.others]?.getAsFloat32Array();

    const maskW = masks[labelIndices.faceSkin]?.width || 256;
    const maskH = masks[labelIndices.faceSkin]?.height || 256;
    const len = maskW * maskH;
    const raw = new Float32Array(len);
    const rawFace = new Float32Array(len);
    const rawHair = new Float32Array(len);
    const rawPerson = new Float32Array(len);

    if (!bodyMask && !faceMask) {
      return null;
    }

    let maxSkinWeight = 0;
    let personPixels = 0;
    for (let i = 0; i < len; i++) {
      const bg = bgMask ? bgMask[i] : 0;
      const hair = hairMask ? hairMask[i] : 0;
      const clothes = clothesMask ? clothesMask[i] : 0;
      const others = othersMask ? othersMask[i] : 0;
      const face = faceMask ? faceMask[i] : 0;
      const body = bodyMask ? bodyMask[i] : 0;
      const skinProb = face + body;

      if (bg < 0.5) personPixels++;
      rawPerson[i] = bgMask ? Math.max(0, Math.min(1, (1 - bg - 0.14) / 0.56)) : 0;

      const domNonHair = Math.max(bg, face, body, clothes, others);
      if (hair > 0.22 && hair >= domNonHair * 0.78) {
        rawHair[i] = Math.min(1, (hair - 0.22) / 0.42);
      }

      // Lock out background, hair, clothes & accessories while preserving full skin area across varied lighting
      const dominantNonSkin = Math.max(bg, hair, clothes, others);
      if (
        bg > 0.42 ||
        hair > 0.4 ||
        clothes > 0.45 ||
        others > 0.48 ||
        skinProb <= dominantNonSkin * 0.92
      ) {
        raw[i] = 0;
        rawFace[i] = 0;
        continue;
      }

      const bgAtten = Math.max(0, 1 - bg * 2.2);
      const nonSkinPenalty = (hair + clothes + others) * 0.48;
      const net = skinProb - nonSkinPenalty;
      if (net <= 0.1) {
        raw[i] = 0;
        rawFace[i] = 0;
      } else {
        const w = Math.min(1, (net - 0.1) / 0.28) * bgAtten;
        raw[i] = w;
        rawFace[i] = face > body ? w : 0;
        if (w > maxSkinWeight) maxSkinWeight = w;
      }
    }

    const personOut = new Float32Array(len);
    const hairOut = new Float32Array(len);
    for (let y = 0; y < maskH; y++) {
      const row = y * maskW;
      const yPrev = y > 0 ? row - maskW : row;
      const yNext = y + 1 < maskH ? row + maskW : row;
      for (let x = 0; x < maskW; x++) {
        const idx = row + x;
        const xL = x > 0 ? x - 1 : x;
        const xR = x + 1 < maskW ? x + 1 : x;
        personOut[idx] =
          (rawPerson[idx] * 4 +
            rawPerson[row + xL] +
            rawPerson[row + xR] +
            rawPerson[yPrev + x] +
            rawPerson[yNext + x]) /
          8;
        if (rawHair[idx] > 0.01) {
          const hBlur =
            (rawHair[idx] * 4 +
              rawHair[row + xL] +
              rawHair[row + xR] +
              rawHair[yPrev + x] +
              rawHair[yNext + x]) /
            8;
          hairOut[idx] = Math.min(rawHair[idx], hBlur);
        }
      }
    }

    const hasPerson = personPixels > 24;
    if (maxSkinWeight < 0.1) {
      return {
        width: maskW,
        height: maskH,
        data: raw,
        faceData: rawFace,
        hairData: hairOut,
        personData: personOut,
        hasPerson,
      };
    }

    // Inward-safe 3x3 edge feathering (never expands into background, hair, or clothes)
    const out = new Float32Array(len);
    const faceOut = new Float32Array(len);
    for (let y = 0; y < maskH; y++) {
      const row = y * maskW;
      const yPrev = y > 0 ? row - maskW : row;
      const yNext = y + 1 < maskH ? row + maskW : row;
      for (let x = 0; x < maskW; x++) {
        const idx = row + x;
        if (raw[idx] <= 0.01) {
          out[idx] = 0;
          faceOut[idx] = 0;
          continue;
        }
        const xL = x > 0 ? x - 1 : x;
        const xR = x + 1 < maskW ? x + 1 : x;
        const blurred =
          (raw[idx] * 4 +
            raw[row + xL] +
            raw[row + xR] +
            raw[yPrev + x] +
            raw[yNext + x]) /
          8;
        out[idx] = Math.min(raw[idx], blurred);
        faceOut[idx] = rawFace[idx];
      }
    }

    return {
      width: maskW,
      height: maskH,
      data: out,
      faceData: faceOut,
      hairData: hairOut,
      personData: personOut,
      hasPerson,
    };
  } catch {
    return null;
  } finally {
    if (result) {
      result.close();
    }
  }
}
