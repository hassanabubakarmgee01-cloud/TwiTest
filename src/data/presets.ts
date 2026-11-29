import { Adjustments, EditState, PresetDefinition, SamplePhoto, VideoSettings } from '../types/editor';

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  clarity: 0,
  sharpen: 0,
  denoise: 0,
  skinGlow: 0,
  autoTouch: 0,
  teethWhiten: 0,
  lipGlow: 0,
  fade: 0,
  vignette: 0,
  grain: 0,
};

export const DEFAULT_VIDEO_SETTINGS: VideoSettings = {
  trimStart: 0,
  trimEnd: 0,
  speed: 1,
  motionSmoothing: 0,
  stabilize: 0,
  targetFps: 60,
  muted: false,
};

export const DEFAULT_BLUE_EYE = {
  intensity: 0,
  radius: 22,
  shade: 'ocean' as const,
  leftEye: { x: 0.44, y: 0.34 },
  rightEye: { x: 0.56, y: 0.34 },
};

export const createDefaultEditState = (): EditState => ({
  adjustments: { ...DEFAULT_ADJUSTMENTS },
  blueEye: {
    ...DEFAULT_BLUE_EYE,
    leftEye: { ...DEFAULT_BLUE_EYE.leftEye },
    rightEye: { ...DEFAULT_BLUE_EYE.rightEye },
  },
  video: { ...DEFAULT_VIDEO_SETTINGS },
  presetId: 'original',
  transform: {
    rotation90: 0,
    straighten: 0,
    flipH: false,
    flipV: false,
    crop: { x: 0, y: 0, width: 1, height: 1 },
    aspectRatio: 'free',
  },
  strokes: [],
  textLayers: [],
  frame: {
    style: 'none',
    thickness: 28,
  },
});

export const SMOOTH_AND_CLEAR_PRESET = {
  adjustments: {
    exposure: 0,
    contrast: 2,
    shadows: 0,
    highlights: 0,
    vibrance: 4,
    clarity: 6,
    sharpen: 0,
    denoise: 76,
    skinGlow: 40,
  } as Partial<Adjustments>,
  video: {
    motionSmoothing: 95,
    stabilize: 35,
    targetFps: 60 as const,
  } as Partial<VideoSettings>,
};

export const PRESETS: PresetDefinition[] = [
  {
    id: 'original',
    name: 'Natural',
    category: 'Color',
    description: 'Neutral sensor response with no color profile.',
    adjustments: {},
  },
  {
    id: 'portra-400',
    name: 'Portra 400',
    category: 'Color',
    description: 'Warm skin tones, lifted shadows, gentle contrast.',
    adjustments: {
      exposure: 6,
      contrast: -6,
      shadows: 18,
      highlights: -14,
      temperature: 12,
      vibrance: 10,
      fade: 12,
      grain: 14,
    },
    splitTone: {
      shadowTint: [6, 4, -2],
      highlightTint: [8, 4, -4],
    },
  },
  {
    id: 'velvia-50',
    name: 'Velvia 50',
    category: 'Color',
    description: 'Deep landscape contrast and saturated foliage.',
    adjustments: {
      contrast: 22,
      highlights: -10,
      shadows: -8,
      vibrance: 28,
      saturation: 16,
      clarity: 18,
    },
    splitTone: {
      shadowTint: [-4, 0, 8],
      highlightTint: [4, 2, -2],
    },
  },
  {
    id: 'cinestill-800',
    name: 'Tungsten 800',
    category: 'Cinematic',
    description: 'Cool twilight shadows with amber highlights.',
    adjustments: {
      contrast: 16,
      temperature: -18,
      tint: -6,
      shadows: 10,
      highlights: -12,
      fade: 8,
      vignette: 22,
      grain: 18,
    },
    splitTone: {
      shadowTint: [-10, 4, 16],
      highlightTint: [14, 6, -8],
    },
  },
  {
    id: 'nordic-mist',
    name: 'Nordic Mist',
    category: 'Cinematic',
    description: 'Muted greens, cool matte blacks, editorial calm.',
    adjustments: {
      contrast: -10,
      temperature: -10,
      saturation: -24,
      vibrance: -10,
      shadows: 14,
      fade: 24,
      clarity: 12,
    },
    splitTone: {
      shadowTint: [-4, 4, 8],
      highlightTint: [2, 4, 4],
    },
  },
  {
    id: 'warm-editorial',
    name: 'Amber Sun',
    category: 'Color',
    description: 'Golden hour warmth with crisp micro-contrast.',
    adjustments: {
      exposure: 4,
      contrast: 12,
      temperature: 22,
      tint: 6,
      shadows: 8,
      clarity: 16,
      vignette: 14,
    },
    splitTone: {
      shadowTint: [8, 2, -6],
      highlightTint: [12, 6, -8],
    },
  },
  {
    id: 'ilford-hp5',
    name: 'Ilford HP5',
    category: 'Monochrome',
    description: 'Classic punchy 400-speed silver monochrome.',
    monochrome: true,
    adjustments: {
      contrast: 24,
      highlights: -10,
      shadows: 12,
      clarity: 22,
      fade: 10,
      grain: 26,
      vignette: 18,
    },
  },
  {
    id: 'silver-gelatin',
    name: 'Silver Print',
    category: 'Monochrome',
    description: 'High-key fine-art darkroom print with deep blacks.',
    monochrome: true,
    adjustments: {
      exposure: 8,
      contrast: 36,
      shadows: -14,
      highlights: 10,
      clarity: 28,
      grain: 12,
    },
  },
];

export const SAMPLE_PHOTOS: SamplePhoto[] = [
  {
    id: 'editorial-portrait',
    title: 'Window Light Portrait',
    subject: 'Editorial Portrait',
    dimensions: '3:4',
    url: '/src/assets/images/sample_editorial_portrait_1795762182062.jpg',
  },
  {
    id: 'alpine-landscape',
    title: 'Alpine Dawn Ridge',
    subject: 'Medium Format Landscape',
    dimensions: '16:9',
    url: '/src/assets/images/sample_alpine_landscape_1795762182310.jpg',
  },
  {
    id: 'urban-twilight',
    title: 'Twilight Cobblestone',
    subject: 'Street & Architecture',
    dimensions: '4:3',
    url: '/src/assets/images/sample_urban_twilight_1795762182229.jpg',
  },
  {
    id: 'still-life',
    title: 'Stoneware & Eucalyptus',
    subject: 'Studio Still Life',
    dimensions: '1:1',
    url: '/src/assets/images/sample_still_life_1795762182927.jpg',
  },
];
