import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  PenLine,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  Wand2,
} from 'lucide-react';
import { DEFAULT_ADJUSTMENTS, DEFAULT_BLUE_EYE, PRESETS } from '../data/presets';
import { renderEditedCanvas } from '../engine/imagePipeline';
import {
  Adjustments,
  AspectRatioKey,
  EditState,
  EditorTool,
  FrameStyle,
  HistogramData,
  MediaType,
  PresetDefinition,
  TextLayer,
} from '../types/editor';
import { HistogramPanel } from './HistogramPanel';

interface InspectorPanelProps {
  mediaType: MediaType;
  activeTool: EditorTool;
  editState: EditState;
  histogram: HistogramData;
  sourceImage: HTMLImageElement | null;
  videoDuration: number;
  onApplySmoothAndClear: () => void;
  onUpdateVideoSettings: (patch: Partial<EditState['video']>, commit?: boolean) => void;
  onChangeAdjustment: (key: keyof Adjustments, value: number, commit?: boolean) => void;
  onResetAdjustmentsGroup: (keys: (keyof Adjustments)[]) => void;
  onApplyPreset: (preset: PresetDefinition) => void;
  onChangeTransform: (patch: Partial<EditState['transform']>, commit?: boolean) => void;
  onSelectAspectRatio: (ratio: AspectRatioKey) => void;
  onResetCrop: () => void;
  brushColor: string;
  onChangeBrushColor: (color: string) => void;
  brushSize: number;
  onChangeBrushSize: (size: number) => void;
  brushOpacity: number;
  onChangeBrushOpacity: (opacity: number) => void;
  brushMode: 'draw' | 'erase';
  onChangeBrushMode: (mode: 'draw' | 'erase') => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
  selectedTextId: string | null;
  onSelectText: (id: string | null) => void;
  onAddTextLayer: () => void;
  onUpdateTextLayer: (id: string, patch: Partial<TextLayer>, commit?: boolean) => void;
  onDeleteTextLayer: (id: string) => void;
  onChangeFrame: (patch: Partial<EditState['frame']>, commit?: boolean) => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number, commit: boolean) => void;
  onReset: () => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  onReset,
}) => {
  const formatted = value > 0 && min < 0 ? `+${value}${unit}` : `${value}${unit}`;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          onDoubleClick={onReset}
          title="Double-click to reset"
          className="text-zinc-300 hover:text-zinc-100 transition-colors text-left cursor-pointer"
        >
          {label}
        </button>
        <button
          type="button"
          onClick={value !== 0 ? onReset : undefined}
          title={value !== 0 ? 'Click to reset to 0' : undefined}
          className={`font-mono-tabular text-[11px] transition-colors ${
            value !== 0
              ? 'text-[#E5A93B] hover:text-[#f5c76b] cursor-pointer'
              : 'text-zinc-500 cursor-default'
          }`}
        >
          {formatted}
        </button>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value), false)}
        onPointerUp={(e) => onChange(Number((e.target as HTMLInputElement).value), true)}
        onKeyUp={(e) => onChange(Number((e.target as HTMLInputElement).value), true)}
        aria-label={label}
        className="kroma-slider"
      />
    </div>
  );
};

interface PresetThumbProps {
  preset: PresetDefinition;
  thumbCanvas: HTMLCanvasElement | null;
  isActive: boolean;
  onSelect: () => void;
}

const PresetThumb: React.FC<PresetThumbProps> = ({
  preset,
  thumbCanvas,
  isActive,
  onSelect,
}) => {
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!thumbCanvas || !previewRef.current) return;
    const dummyState: EditState = {
      adjustments: { ...DEFAULT_ADJUSTMENTS, ...preset.adjustments },
      blueEye: {
        ...DEFAULT_BLUE_EYE,
        leftEye: { ...DEFAULT_BLUE_EYE.leftEye },
        rightEye: { ...DEFAULT_BLUE_EYE.rightEye },
      },
      video: {
        trimStart: 0,
        trimEnd: 0,
        speed: 1,
        motionSmoothing: 0,
        stabilize: 0,
        targetFps: 60,
        muted: false,
      },
      presetId: preset.id,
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
      frame: { style: 'none', thickness: 0 },
    };
    renderEditedCanvas(thumbCanvas, previewRef.current, dummyState, {
      applyCrop: false,
      includeFrame: false,
    });
  }, [thumbCanvas, preset]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group text-left rounded-lg overflow-hidden border transition-all cursor-pointer bg-[#111113] ${
        isActive
          ? 'border-[#E5A93B] ring-1 ring-[#E5A93B]/40'
          : 'border-zinc-800 hover:border-zinc-600'
      }`}
    >
      <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-900">
        {thumbCanvas ? (
          <canvas ref={previewRef} className="w-full h-full object-cover block" />
        ) : (
          <div className="w-full h-full bg-zinc-900 flex items-center justify-center text-[11px] text-zinc-500">
            {preset.category}
          </div>
        )}
      </div>
      <div className="px-2.5 py-2 flex items-center justify-between gap-1">
        <span className="text-xs font-medium text-zinc-200 truncate">{preset.name}</span>
        {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#E5A93B] shrink-0" />}
      </div>
    </button>
  );
};

const BRUSH_SWATCHES = ['#FFFFFF', '#111113', '#E5A93B', '#EF4444', '#3B82F6', '#10B981'];

const FRAME_OPTIONS: { id: FrameStyle; label: string; swatch: string }[] = [
  { id: 'none', label: 'No Frame', swatch: 'transparent' },
  { id: 'gallery-white', label: 'Gallery White', swatch: '#F7F7F5' },
  { id: 'warm-paper', label: 'Warm Cotton', swatch: '#EFECE4' },
  { id: 'darkroom-slate', label: 'Studio Slate', swatch: '#27272A' },
  { id: 'jet-black', label: 'Obsidian Matte', swatch: '#09090B' },
];

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  mediaType,
  activeTool,
  editState,
  histogram,
  sourceImage,
  videoDuration,
  onApplySmoothAndClear,
  onUpdateVideoSettings,
  onChangeAdjustment,
  onResetAdjustmentsGroup,
  onApplyPreset,
  onChangeTransform,
  onSelectAspectRatio,
  onResetCrop,
  brushColor,
  onChangeBrushColor,
  brushSize,
  onChangeBrushSize,
  brushOpacity,
  onChangeBrushOpacity,
  brushMode,
  onChangeBrushMode,
  onUndoStroke,
  onClearStrokes,
  selectedTextId,
  onSelectText,
  onAddTextLayer,
  onUpdateTextLayer,
  onDeleteTextLayer,
  onChangeFrame,
}) => {
  const [presetCategory, setPresetCategory] = useState<'All' | PresetDefinition['category']>('All');

  const presetThumbCanvas = useMemo(() => {
    if (mediaType !== 'image' || !sourceImage || !sourceImage.naturalWidth) return null;
    const maxDim = 160;
    const scale = Math.min(1, maxDim / Math.max(sourceImage.naturalWidth, sourceImage.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sourceImage.naturalWidth * scale));
    c.height = Math.max(1, Math.round(sourceImage.naturalHeight * scale));
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(sourceImage, 0, 0, c.width, c.height);
    }
    return c;
  }, [mediaType, sourceImage]);

  const filteredPresets = useMemo(() => {
    if (presetCategory === 'All') return PRESETS;
    return PRESETS.filter((p) => p.category === presetCategory);
  }, [presetCategory]);

  const activeTextLayer = useMemo(
    () => editState.textLayers.find((l) => l.id === selectedTextId) || null,
    [editState.textLayers, selectedTextId]
  );

  const effectiveTrimEnd =
    editState.video.trimEnd > editState.video.trimStart
      ? editState.video.trimEnd
      : videoDuration;

  return (
    <aside className="w-[310px] xl:w-[328px] h-full bg-[#18181B] border-l border-zinc-800/80 flex flex-col shrink-0">
      <HistogramPanel data={histogram} />

      <div className="flex-1 overflow-y-auto kroma-scroll px-4 py-4 space-y-6">
        {activeTool === 'video' && (
          <section className="space-y-5">
            {/* One-Click Smooth & Clear Enhancer */}
            <div className="p-3.5 rounded-lg bg-[#111113] border border-zinc-800 space-y-2.5">
              <div className="text-xs font-semibold text-zinc-100">
                Smooth &amp; Clear Enhancement
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Applies 60 fps motion blending, edge stabilization, noise cleanup, and crisp detail sharpening in one step.
              </p>
              <button
                type="button"
                onClick={onApplySmoothAndClear}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-[#E5A93B] hover:bg-[#EEB64D] text-xs font-semibold text-zinc-950 transition-colors cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Make Video Smooth &amp; Clear
              </button>
            </div>

            <div className="h-px bg-zinc-800/80" />

            {/* Smoothness & Stabilization */}
            <div className="space-y-3.5">
              <h3 className="text-xs font-semibold text-zinc-200">Motion &amp; Stability</h3>
              <SliderRow
                label="Motion Smoothing"
                value={editState.video.motionSmoothing}
                min={0}
                max={100}
                unit="%"
                onChange={(v, c) => onUpdateVideoSettings({ motionSmoothing: v }, c)}
                onReset={() => onUpdateVideoSettings({ motionSmoothing: 0 }, true)}
              />
              <SliderRow
                label="Edge Stabilization"
                value={editState.video.stabilize}
                min={0}
                max={100}
                unit="%"
                onChange={(v, c) => onUpdateVideoSettings({ stabilize: v }, c)}
                onReset={() => onUpdateVideoSettings({ stabilize: 0 }, true)}
              />

              <div>
                <label className="block text-xs text-zinc-300 mb-2">Target Frame Rate</label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                  {([30, 60] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => onUpdateVideoSettings({ targetFps: fps }, true)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        editState.video.targetFps === fps
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {fps} fps
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-px bg-zinc-800/80" />

            {/* Clarity & Crispness Quick Controls */}
            <div className="space-y-3.5">
              <h3 className="text-xs font-semibold text-zinc-200">Video Clarity</h3>
              <SliderRow
                label="Sharpen Edges"
                value={editState.adjustments.sharpen}
                min={0}
                max={100}
                onChange={(v, c) => onChangeAdjustment('sharpen', v, c)}
                onReset={() => onChangeAdjustment('sharpen', 0, true)}
              />
              <SliderRow
                label="Noise Reduction"
                value={editState.adjustments.denoise}
                min={0}
                max={100}
                onChange={(v, c) => onChangeAdjustment('denoise', v, c)}
                onReset={() => onChangeAdjustment('denoise', 0, true)}
              />
              <SliderRow
                label="Clarity"
                value={editState.adjustments.clarity}
                min={0}
                max={100}
                onChange={(v, c) => onChangeAdjustment('clarity', v, c)}
                onReset={() => onChangeAdjustment('clarity', 0, true)}
              />
            </div>

            <div className="h-px bg-zinc-800/80" />

            {/* Speed & Trim */}
            <div className="space-y-3.5">
              <h3 className="text-xs font-semibold text-zinc-200">Playback Speed</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onUpdateVideoSettings({ speed: sp }, true)}
                    className={`py-1.5 text-xs font-mono-tabular rounded-md border transition-colors cursor-pointer ${
                      editState.video.speed === sp
                        ? 'bg-zinc-800 border-[#E5A93B] text-zinc-100'
                        : 'bg-[#111113] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>

              {videoDuration > 0 && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-zinc-400">Trimmed Range</span>
                  <span className="font-mono-tabular text-zinc-200">
                    {editState.video.trimStart.toFixed(1)}s – {effectiveTrimEnd.toFixed(1)}s
                  </span>
                </div>
              )}
            </div>
          </section>
        )}

        {activeTool === 'adjust' && (
          <>
            {/* Quick Smooth & Clear button when editing photos too */}
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="text-xs text-zinc-400">One-click clarity boost</span>
              <button
                type="button"
                onClick={onApplySmoothAndClear}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-[#E5A93B] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3 h-3" />
                Auto Clear
              </button>
            </div>

            <div className="h-px bg-zinc-800/80" />

            {/* Light Group */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">Light</h3>
                <button
                  type="button"
                  onClick={() =>
                    onResetAdjustmentsGroup(['exposure', 'contrast', 'highlights', 'shadows'])
                  }
                  className="text-[11px] text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <SliderRow
                label="Exposure"
                value={editState.adjustments.exposure}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('exposure', v, c)}
                onReset={() => onChangeAdjustment('exposure', 0, true)}
              />
              <SliderRow
                label="Contrast"
                value={editState.adjustments.contrast}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('contrast', v, c)}
                onReset={() => onChangeAdjustment('contrast', 0, true)}
              />
              <SliderRow
                label="Highlights"
                value={editState.adjustments.highlights}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('highlights', v, c)}
                onReset={() => onChangeAdjustment('highlights', 0, true)}
              />
              <SliderRow
                label="Shadows"
                value={editState.adjustments.shadows}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('shadows', v, c)}
                onReset={() => onChangeAdjustment('shadows', 0, true)}
              />
            </section>

            <div className="h-px bg-zinc-800/80" />

            {/* Color Group */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">Color</h3>
                <button
                  type="button"
                  onClick={() =>
                    onResetAdjustmentsGroup(['temperature', 'tint', 'vibrance', 'saturation'])
                  }
                  className="text-[11px] text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <SliderRow
                label="Temperature"
                value={editState.adjustments.temperature}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('temperature', v, c)}
                onReset={() => onChangeAdjustment('temperature', 0, true)}
              />
              <SliderRow
                label="Tint"
                value={editState.adjustments.tint}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('tint', v, c)}
                onReset={() => onChangeAdjustment('tint', 0, true)}
              />
              <SliderRow
                label="Vibrance"
                value={editState.adjustments.vibrance}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('vibrance', v, c)}
                onReset={() => onChangeAdjustment('vibrance', 0, true)}
              />
              <SliderRow
                label="Saturation"
                value={editState.adjustments.saturation}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('saturation', v, c)}
                onReset={() => onChangeAdjustment('saturation', 0, true)}
              />
            </section>

            <div className="h-px bg-zinc-800/80" />

            {/* Detail & Film Group */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">Detail &amp; Crispness</h3>
                <button
                  type="button"
                  onClick={() =>
                    onResetAdjustmentsGroup([
                      'sharpen',
                      'denoise',
                      'clarity',
                      'fade',
                      'vignette',
                      'grain',
                    ])
                  }
                  className="text-[11px] text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <SliderRow
                label="Sharpen"
                value={editState.adjustments.sharpen}
                min={0}
                max={100}
                onChange={(v, c) => onChangeAdjustment('sharpen', v, c)}
                onReset={() => onChangeAdjustment('sharpen', 0, true)}
              />
              <SliderRow
                label="Denoise"
                value={editState.adjustments.denoise}
                min={0}
                max={100}
                onChange={(v, c) => onChangeAdjustment('denoise', v, c)}
                onReset={() => onChangeAdjustment('denoise', 0, true)}
              />
              <SliderRow
                label="Clarity"
                value={editState.adjustments.clarity}
                min={0}
                max={100}
                onChange={(v, c) => onChangeAdjustment('clarity', v, c)}
                onReset={() => onChangeAdjustment('clarity', 0, true)}
              />
              <SliderRow
                label="Fade"
                value={editState.adjustments.fade}
                min={0}
                max={100}
                onChange={(v, c) => onChangeAdjustment('fade', v, c)}
                onReset={() => onChangeAdjustment('fade', 0, true)}
              />
              <SliderRow
                label="Vignette"
                value={editState.adjustments.vignette}
                min={-100}
                max={100}
                onChange={(v, c) => onChangeAdjustment('vignette', v, c)}
                onReset={() => onChangeAdjustment('vignette', 0, true)}
              />
              <SliderRow
                label="Film Grain"
                value={editState.adjustments.grain}
                min={0}
                max={100}
                onChange={(v, c) => onChangeAdjustment('grain', v, c)}
                onReset={() => onChangeAdjustment('grain', 0, true)}
              />
            </section>
          </>
        )}

        {activeTool === 'presets' && (
          <section className="space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-zinc-200 mb-2.5">Color Profiles</h3>
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                {(['All', 'Color', 'Cinematic', 'Monochrome'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPresetCategory(cat)}
                    className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                      presetCategory === cat
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {cat === 'Monochrome' ? 'B&W' : cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {filteredPresets.map((preset) => (
                <PresetThumb
                  key={preset.id}
                  preset={preset}
                  thumbCanvas={presetThumbCanvas}
                  isActive={editState.presetId === preset.id}
                  onSelect={() => onApplyPreset(preset)}
                />
              ))}
            </div>
          </section>
        )}

        {activeTool === 'crop' && (
          <section className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-xs font-semibold text-zinc-200">Aspect Ratio</h3>
                <button
                  type="button"
                  onClick={onResetCrop}
                  className="text-[11px] text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  Reset Crop
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['free', '1:1', '4:3', '3:4', '16:9', '9:16', '3:2'] as AspectRatioKey[]).map(
                  (ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => onSelectAspectRatio(ratio)}
                      className={`py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        editState.transform.aspectRatio === ratio
                          ? 'bg-zinc-800 border-[#E5A93B] text-zinc-100'
                          : 'bg-[#111113] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                      }`}
                    >
                      {ratio === 'free' ? 'Free' : ratio}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="h-px bg-zinc-800/80" />

            <SliderRow
              label="Straighten"
              value={editState.transform.straighten}
              min={-45}
              max={45}
              step={0.5}
              unit="°"
              onChange={(v, c) => onChangeTransform({ straighten: v }, c)}
              onReset={() => onChangeTransform({ straighten: 0 }, true)}
            />

            <div className="h-px bg-zinc-800/80" />

            <div>
              <h3 className="text-xs font-semibold text-zinc-200 mb-2.5">Orientation</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeTransform(
                      {
                        rotation90: (((editState.transform.rotation90 + 270) % 360) as
                          | 0
                          | 90
                          | 180
                          | 270),
                      },
                      true
                    )
                  }
                  className="flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-[#111113] border border-zinc-800 hover:border-zinc-600 text-xs text-zinc-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Rotate Left
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTransform(
                      {
                        rotation90: (((editState.transform.rotation90 + 90) % 360) as
                          | 0
                          | 90
                          | 180
                          | 270),
                      },
                      true
                    )
                  }
                  className="flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-[#111113] border border-zinc-800 hover:border-zinc-600 text-xs text-zinc-200 transition-colors cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Rotate Right
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTransform({ flipH: !editState.transform.flipH }, true)
                  }
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md border text-xs transition-colors cursor-pointer ${
                    editState.transform.flipH
                      ? 'bg-zinc-800 border-[#E5A93B] text-zinc-100'
                      : 'bg-[#111113] border-zinc-800 hover:border-zinc-600 text-zinc-200'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  Flip Horiz
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTransform({ flipV: !editState.transform.flipV }, true)
                  }
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md border text-xs transition-colors cursor-pointer ${
                    editState.transform.flipV
                      ? 'bg-zinc-800 border-[#E5A93B] text-zinc-100'
                      : 'bg-[#111113] border-zinc-800 hover:border-zinc-600 text-zinc-200'
                  }`}
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                  Flip Vert
                </button>
              </div>
            </div>
          </section>
        )}

        {activeTool === 'draw' && (
          <section className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-zinc-200 mb-2.5">Markup Tool</h3>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                <button
                  type="button"
                  onClick={() => onChangeBrushMode('draw')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    brushMode === 'draw'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <PenLine className="w-3.5 h-3.5" />
                  Brush
                </button>
                <button
                  type="button"
                  onClick={() => onChangeBrushMode('erase')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    brushMode === 'erase'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Eraser
                </button>
              </div>
            </div>

            {brushMode === 'draw' && (
              <div>
                <h3 className="text-xs font-semibold text-zinc-200 mb-2.5">Ink Color</h3>
                <div className="flex items-center gap-2 flex-wrap">
                  {BRUSH_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => onChangeBrushColor(swatch)}
                      aria-label={`Select color ${swatch}`}
                      style={{ backgroundColor: swatch }}
                      className={`w-7 h-7 rounded-full border transition-transform cursor-pointer ${
                        brushColor.toLowerCase() === swatch.toLowerCase()
                          ? 'border-[#E5A93B] scale-110 ring-2 ring-[#E5A93B]/30'
                          : 'border-zinc-600 hover:scale-105'
                      }`}
                    />
                  ))}
                  <label className="w-7 h-7 rounded-full border border-zinc-600 overflow-hidden cursor-pointer relative flex items-center justify-center bg-zinc-900 text-[10px] text-zinc-400">
                    <span>+</span>
                    <input
                      type="color"
                      value={brushColor}
                      onChange={(e) => onChangeBrushColor(e.target.value)}
                      aria-label="Custom brush color"
                      className="opacity-0 absolute inset-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}

            <SliderRow
              label="Brush Size"
              value={brushSize}
              min={4}
              max={90}
              unit="px"
              onChange={(v) => onChangeBrushSize(v)}
              onReset={() => onChangeBrushSize(18)}
            />

            {brushMode === 'draw' && (
              <SliderRow
                label="Opacity"
                value={Math.round(brushOpacity * 100)}
                min={10}
                max={100}
                unit="%"
                onChange={(v) => onChangeBrushOpacity(v / 100)}
                onReset={() => onChangeBrushOpacity(1)}
              />
            )}

            <div className="h-px bg-zinc-800/80" />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onUndoStroke}
                disabled={editState.strokes.length === 0}
                className="flex-1 py-2 px-3 rounded-md bg-[#111113] border border-zinc-800 hover:border-zinc-600 disabled:opacity-40 text-xs text-zinc-200 transition-colors cursor-pointer"
              >
                Undo Stroke
              </button>
              <button
                type="button"
                onClick={onClearStrokes}
                disabled={editState.strokes.length === 0}
                className="flex-1 py-2 px-3 rounded-md bg-[#111113] border border-zinc-800 hover:border-red-500/60 disabled:opacity-40 text-xs text-zinc-300 hover:text-red-300 transition-colors cursor-pointer"
              >
                Clear All ({editState.strokes.length})
              </button>
            </div>
          </section>
        )}

        {activeTool === 'text' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-200">Typography Layers</h3>
              <button
                type="button"
                onClick={onAddTextLayer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#E5A93B] hover:bg-[#EEB64D] text-xs font-semibold text-zinc-950 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Text
              </button>
            </div>

            {editState.textLayers.length === 0 ? (
              <p className="text-xs text-zinc-500 leading-relaxed py-4 text-center border border-dashed border-zinc-800 rounded-lg">
                Add a typography layer to place titles, captions, or credits onto your photo or video.
              </p>
            ) : (
              <div className="space-y-1.5">
                {editState.textLayers.map((layer) => (
                  <div
                    key={layer.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md border transition-colors ${
                      layer.id === selectedTextId
                        ? 'bg-zinc-800/80 border-[#E5A93B]'
                        : 'bg-[#111113] border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectText(layer.id)}
                      className="flex-1 text-left text-xs text-zinc-200 truncate cursor-pointer"
                    >
                      {layer.text || 'Untitled text'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTextLayer(layer.id)}
                      aria-label="Delete text layer"
                      className="p-1 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activeTextLayer && (
              <>
                <div className="h-px bg-zinc-800/80" />
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="text-layer-content"
                      className="block text-xs font-medium text-zinc-400 mb-1.5"
                    >
                      Caption Content
                    </label>
                    <textarea
                      id="text-layer-content"
                      rows={2}
                      value={activeTextLayer.text}
                      onChange={(e) =>
                        onUpdateTextLayer(activeTextLayer.id, { text: e.target.value }, false)
                      }
                      onBlur={() =>
                        onUpdateTextLayer(activeTextLayer.id, { text: activeTextLayer.text }, true)
                      }
                      className="w-full px-3 py-2 text-xs bg-[#111113] border border-zinc-800 focus:border-[#E5A93B] rounded-md text-zinc-100 outline-none resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Typeface
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                      {(
                        [
                          { id: 'sans', label: 'Sans' },
                          { id: 'serif', label: 'Serif' },
                          { id: 'mono', label: 'Mono' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            onUpdateTextLayer(activeTextLayer.id, { fontFamily: f.id }, true)
                          }
                          className={`py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                            activeTextLayer.fontFamily === f.id
                              ? 'bg-zinc-800 text-zinc-100 font-medium'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#111113] rounded-lg border border-zinc-800 flex-1">
                      {(
                        [
                          { id: 'left', icon: AlignLeft },
                          { id: 'center', icon: AlignCenter },
                          { id: 'right', icon: AlignRight },
                        ] as const
                      ).map((a) => {
                        const Icon = a.icon;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() =>
                              onUpdateTextLayer(activeTextLayer.id, { align: a.id }, true)
                            }
                            aria-label={`Align ${a.id}`}
                            className={`py-1.5 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                              activeTextLayer.align === a.id
                                ? 'bg-zinc-800 text-zinc-100'
                                : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTextLayer(
                          activeTextLayer.id,
                          { fontWeight: activeTextLayer.fontWeight === 700 ? 500 : 700 },
                          true
                        )
                      }
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        activeTextLayer.fontWeight === 700
                          ? 'bg-zinc-800 border-[#E5A93B] text-zinc-100'
                          : 'bg-[#111113] border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Bold
                    </button>
                  </div>

                  <SliderRow
                    label="Size"
                    value={activeTextLayer.fontSize}
                    min={18}
                    max={180}
                    unit="px"
                    onChange={(v, c) =>
                      onUpdateTextLayer(activeTextLayer.id, { fontSize: v }, c)
                    }
                    onReset={() =>
                      onUpdateTextLayer(activeTextLayer.id, { fontSize: 64 }, true)
                    }
                  />

                  <SliderRow
                    label="Tracking"
                    value={activeTextLayer.letterSpacing}
                    min={-4}
                    max={24}
                    unit="px"
                    onChange={(v, c) =>
                      onUpdateTextLayer(activeTextLayer.id, { letterSpacing: v }, c)
                    }
                    onReset={() =>
                      onUpdateTextLayer(activeTextLayer.id, { letterSpacing: 0 }, true)
                    }
                  />

                  <SliderRow
                    label="Opacity"
                    value={Math.round(activeTextLayer.opacity * 100)}
                    min={10}
                    max={100}
                    unit="%"
                    onChange={(v, c) =>
                      onUpdateTextLayer(activeTextLayer.id, { opacity: v / 100 }, c)
                    }
                    onReset={() =>
                      onUpdateTextLayer(activeTextLayer.id, { opacity: 1 }, true)
                    }
                  />

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-300">Drop Shadow</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTextLayer(
                          activeTextLayer.id,
                          { shadow: !activeTextLayer.shadow },
                          true
                        )
                      }
                      className={`px-3 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                        activeTextLayer.shadow
                          ? 'bg-zinc-800 border-[#E5A93B] text-zinc-100'
                          : 'bg-[#111113] border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {activeTextLayer.shadow ? 'On' : 'Off'}
                    </button>
                  </div>

                  <div>
                    <span className="block text-xs text-zinc-400 mb-2">Text Color</span>
                    <div className="flex items-center gap-2">
                      {['#FFFFFF', '#111113', '#E5A93B', '#EFECE4', '#D4D4D8'].map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() =>
                            onUpdateTextLayer(activeTextLayer.id, { color: swatch }, true)
                          }
                          style={{ backgroundColor: swatch }}
                          aria-label={`Text color ${swatch}`}
                          className={`w-6 h-6 rounded-full border cursor-pointer ${
                            activeTextLayer.color.toLowerCase() === swatch.toLowerCase()
                              ? 'border-[#E5A93B] ring-2 ring-[#E5A93B]/30'
                              : 'border-zinc-600'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        value={activeTextLayer.color}
                        onChange={(e) =>
                          onUpdateTextLayer(activeTextLayer.id, { color: e.target.value }, true)
                        }
                        aria-label="Custom text color"
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {activeTool === 'frame' && (
          <section className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-zinc-200 mb-2.5">Gallery Passe-Partout</h3>
              <div className="space-y-1.5">
                {FRAME_OPTIONS.map((opt) => {
                  const isActive = editState.frame.style === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeFrame({ style: opt.id }, true)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-zinc-800/80 border-[#E5A93B] text-zinc-100'
                          : 'bg-[#111113] border-zinc-800 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-4 h-4 rounded-xs border border-zinc-600 shrink-0"
                          style={{
                            background:
                              opt.swatch === 'transparent'
                                ? 'repeating-linear-gradient(45deg, #27272a, #27272a 2px, #18181b 2px, #18181b 4px)'
                                : opt.swatch,
                          }}
                        />
                        <span className="text-xs font-medium">{opt.label}</span>
                      </div>
                      {isActive && <span className="text-[11px] text-[#E5A93B]">Selected</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {editState.frame.style !== 'none' && (
              <>
                <div className="h-px bg-zinc-800/80" />
                <SliderRow
                  label="Mat Border Width"
                  value={editState.frame.thickness}
                  min={5}
                  max={100}
                  unit="%"
                  onChange={(v, c) => onChangeFrame({ thickness: v }, c)}
                  onReset={() => onChangeFrame({ thickness: 28 }, true)}
                />
              </>
            )}
          </section>
        )}
      </div>
    </aside>
  );
};
