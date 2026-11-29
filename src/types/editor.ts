export type MediaType = 'image' | 'video';

export type EditorTool = 'video' | 'adjust' | 'presets' | 'crop' | 'draw' | 'text' | 'frame';

export interface Adjustments {
  exposure: number;    // -100 to +100
  contrast: number;    // -100 to +100
  highlights: number;  // -100 to +100
  shadows: number;     // -100 to +100
  temperature: number; // -100 to +100
  tint: number;        // -100 to +100
  vibrance: number;    // -100 to +100
  saturation: number;  // -100 to +100
  clarity: number;     // 0 to +100
  sharpen: number;     // 0 to +100 (Glureyes white-golden eye effect)
  denoise: number;     // 0 to +100 (skin & body surface smoothing)
  skinGlow: number;    // 0 to +100 (even tone & clean radiance)
  autoTouch: number;   // 0 to +100 (portrait depth, bright sunlit clarity, vivid pop & golden skin)
  teethWhiten: number; // 0 to +100 (natural smile brightening & yellow neutralization)
  lipGlow: number;     // 0 to +100 (healthy rose-berry lip tint & satin sheen)
  fade: number;        // 0 to +100
  vignette: number;    // -100 to +100
  grain: number;       // 0 to +100
}

export interface CustomLookPreset {
  id: string;
  name: string;
  presetId: string;
  adjustments: {
    denoise: number;
    skinGlow: number;
    autoTouch: number;
    sharpen: number;
    teethWhiten: number;
    lipGlow: number;
    exposure: number;
    contrast: number;
    shadows: number;
    temperature: number;
    clarity: number;
    vibrance: number;
  };
  createdMs: number;
}

export type BlueEyeShade = 'sky' | 'ocean' | 'sapphire' | 'ice';

export interface EyePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface BlueEyeSettings {
  intensity: number; // 0 to 100
  radius: number;    // 8 to 60 (relative to 1000px shorter side)
  shade: BlueEyeShade;
  leftEye: EyePoint;
  rightEye: EyePoint;
}

export interface VideoSettings {
  trimStart: number;       // seconds
  trimEnd: number;         // seconds (0 means full duration)
  speed: number;           // 0.5, 0.75, 1, 1.25, 1.5, 2
  motionSmoothing: number; // 0 to 100 (temporal frame blending)
  stabilize: number;       // 0 to 100 (steady-crop & horizon damping)
  targetFps: 30 | 60;      // playback / export smoothness
  muted: boolean;
}

export type AspectRatioKey = 'free' | '1:1' | '4:3' | '3:4' | '16:9' | '9:16' | '3:2';

export interface CropRect {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}

export interface TransformState {
  rotation90: 0 | 90 | 180 | 270;
  straighten: number; // -45 to +45 degrees
  flipH: boolean;
  flipV: boolean;
  crop: CropRect;
  aspectRatio: AspectRatioKey;
}

export interface BrushPoint {
  x: number; // normalized 0..1 in transformed space
  y: number; // normalized 0..1 in transformed space
}

export interface BrushStroke {
  id: string;
  points: BrushPoint[];
  color: string;
  size: number; // relative to 1000px base
  opacity: number; // 0..1
  mode: 'draw' | 'erase';
}

export interface TextLayer {
  id: string;
  text: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  fontSize: number; // relative to 1000px base
  color: string;
  fontFamily: 'sans' | 'serif' | 'mono';
  fontWeight: 500 | 700;
  letterSpacing: number; // px
  align: 'left' | 'center' | 'right';
  shadow: boolean;
  opacity: number; // 0..1
}

export type FrameStyle = 'none' | 'gallery-white' | 'warm-paper' | 'darkroom-slate' | 'jet-black';

export interface FrameSettings {
  style: FrameStyle;
  thickness: number; // 0 to 100
}

export interface EditState {
  adjustments: Adjustments;
  blueEye: BlueEyeSettings;
  video: VideoSettings;
  presetId: string;
  transform: TransformState;
  strokes: BrushStroke[];
  textLayers: TextLayer[];
  frame: FrameSettings;
}

export interface PresetDefinition {
  id: string;
  name: string;
  category: 'Color' | 'Monochrome' | 'Cinematic';
  description: string;
  adjustments: Partial<Adjustments>;
  monochrome?: boolean;
  splitTone?: {
    shadowTint: [number, number, number];
    highlightTint: [number, number, number];
  };
}

export interface SamplePhoto {
  id: string;
  title: string;
  subject: string;
  dimensions: string;
  url: string;
}

export interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
  maxCount: number;
}
