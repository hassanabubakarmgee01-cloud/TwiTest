import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  Columns2,
  Crop,
  Download,
  Droplets,
  Eye,
  Heart,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Share2,
  Smile,
  Sparkles,
  Sun,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createDefaultEditState,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_VIDEO_SETTINGS,
  PRESETS,
} from '../../data/presets';
import {
  createRenderWorkspace,
  getTransformedBaseSize,
  renderEditedCanvas,
} from '../../engine/imagePipeline';
import { preloadBodySegmenter } from '../../engine/bodySegmentation';
import { EditHistoryItem } from '../../firebase';
import {
  AspectRatioKey,
  CropRect,
  CustomLookPreset,
  EditState,
  MediaType,
} from '../../types/editor';

type BottomEditTool = 'smooth' | 'filters' | 'face';
type SmoothControlKey =
  | 'denoise'
  | 'skinGlow'
  | 'autoTouch'
  | 'sharpen'
  | 'teethWhiten'
  | 'lipGlow';

const SMOOTH_CONTROLS: {
  key: SmoothControlKey;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'denoise', label: 'Smooth', icon: Droplets },
  { key: 'skinGlow', label: 'Skin Tone Smooth', icon: Sun },
  { key: 'autoTouch', label: 'AutoTouch', icon: Sparkles },
  {
    key: 'sharpen',
    label: 'Glureyes',
    hint: 'Turns the black of the eye into glowing white-golden',
    icon: Eye,
  },
  {
    key: 'teethWhiten',
    label: 'Teeth Whiten',
    hint: 'Brightens teeth naturally while keeping lips untouched',
    icon: Smile,
  },
  {
    key: 'lipGlow',
    label: 'Lip Glow',
    hint: 'Adds healthy rose tint and soft satin sheen to lips',
    icon: Heart,
  },
];

interface EditingScreenProps {
  mediaType: MediaType;
  sourceUrl: string;
  fileName: string;
  historySessionId?: string;
  onSaveHistory?: (entry: Omit<EditHistoryItem, 'updatedMs'>) => void;
  customPresets?: CustomLookPreset[];
  onSaveCustomPreset?: (preset: Omit<CustomLookPreset, 'createdMs'>) => Promise<void> | void;
  onDeleteCustomPreset?: (presetId: string) => void;
  onBack: () => void;
}

const TOOL_TABS: {
  id: Exclude<BottomEditTool, 'smooth'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'filters', label: 'Filters', icon: Sparkles },
  { id: 'face', label: 'Face', icon: Smile },
];

const CROP_RATIOS: { id: AspectRatioKey; ratio: number | null; label: string }[] = [
  { id: 'free', ratio: null, label: 'Full' },
  { id: '1:1', ratio: 1, label: '1:1' },
  { id: '3:4', ratio: 3 / 4, label: '3:4' },
  { id: '9:16', ratio: 9 / 16, label: '9:16' },
];

function buildEditSummary(state: EditState, mediaType: MediaType): string {
  const parts: string[] = [];
  if (state.adjustments.autoTouch > 0) {
    parts.push('AutoTouch');
  } else if (state.adjustments.denoise > 0 || state.adjustments.skinGlow > 0) {
    parts.push('Skin Smooth');
  }
  if (state.adjustments.sharpen > 0) {
    parts.push('Glureyes');
  }
  if (state.adjustments.teethWhiten > 0) {
    parts.push('Teeth Whiten');
  }
  if (state.adjustments.lipGlow > 0) {
    parts.push('Lip Glow');
  }
  if (state.blueEye.intensity > 0) {
    const shadeLabel =
      state.blueEye.shade.charAt(0).toUpperCase() + state.blueEye.shade.slice(1);
    parts.push(`${shadeLabel} Eye`);
  }
  if (state.presetId && state.presetId !== 'natural') {
    const preset = PRESETS.find((p) => p.id === state.presetId);
    if (preset) parts.push(preset.name);
  }
  if (mediaType === 'video' && state.video.motionSmoothing > 0) {
    parts.push('60fps Smooth');
  }
  if (state.transform.aspectRatio !== 'free') {
    parts.push(state.transform.aspectRatio);
  }
  if (parts.length === 0) {
    return mediaType === 'video' ? 'Video Edit' : 'Photo Edit';
  }
  return parts.slice(0, 3).join(' · ').slice(0, 120);
}

function captureCanvasThumbnail(canvas: HTMLCanvasElement | null): string {
  if (!canvas || !canvas.width || !canvas.height) return '';
  try {
    const maxEdge = 220;
    const scale = Math.min(1, maxEdge / Math.max(canvas.width, canvas.height));
    const thumb = document.createElement('canvas');
    thumb.width = Math.max(1, Math.round(canvas.width * scale));
    thumb.height = Math.max(1, Math.round(canvas.height * scale));
    const ctx = thumb.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    let dataUrl = thumb.toDataURL('image/jpeg', 0.72);
    if (dataUrl.length > 36000) {
      dataUrl = thumb.toDataURL('image/jpeg', 0.5);
    }
    return dataUrl.slice(0, 40000);
  } catch {
    return '';
  }
}

function cloneEditState(state: EditState): EditState {
  return {
    ...state,
    adjustments: { ...state.adjustments },
    blueEye: {
      ...state.blueEye,
      leftEye: { ...state.blueEye.leftEye },
      rightEye: { ...state.blueEye.rightEye },
    },
    video: { ...state.video },
    transform: {
      ...state.transform,
      crop: { ...state.transform.crop },
    },
    strokes: [...state.strokes],
    textLayers: [...state.textLayers],
    frame: { ...state.frame },
  };
}

function statesDiffer(a: EditState, b: EditState): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

export const EditingScreen: React.FC<EditingScreenProps> = ({
  mediaType,
  sourceUrl,
  fileName,
  historySessionId,
  onSaveHistory,
  customPresets = [],
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onBack,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const videoElRef = useRef<HTMLVideoElement>(null);
  const videoWorkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workspaceRef = useRef(createRenderWorkspace());
  const sessionHistoryIdRef = useRef<string>(
    historySessionId || `edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const hasEditedRef = useRef(false);

  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [videoDims, setVideoDims] = useState({ width: 0, height: 0 });
  const [videoDuration, setVideoDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [activeTool, setActiveTool] = useState<BottomEditTool>('smooth');
  const [activeSmoothControl, setActiveSmoothControl] = useState<SmoothControlKey | null>(null);
  const [editState, setEditState] = useState<EditState>(createDefaultEditState);
  const editStateRef = useRef<EditState>(editState);
  editStateRef.current = editState;
  const [editInteractionTick, setEditInteractionTick] = useState(0);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<EditState[]>([]);
  const [redoStack, setRedoStack] = useState<EditState[]>([]);
  const pendingSliderUndoRef = useRef<EditState | null>(null);

  // Before / After toggle + Split Slider
  const [isPreviewOriginal, setIsPreviewOriginal] = useState(false);
  const [isSplitPreview, setIsSplitPreview] = useState(false);
  const [splitPercent, setSplitPercent] = useState(50);
  const [draggingSplit, setDraggingSplit] = useState(false);

  // Pinch-to-Zoom & Pan
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
  } | null>(null);
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  // Custom Saved Presets UI
  const [saveLookOpen, setSaveLookOpen] = useState(false);
  const [lookNameDraft, setLookNameDraft] = useState('');
  const [savingLook, setSavingLook] = useState(false);
  const [lookSaveFeedback, setLookSaveFeedback] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportCompleted, setExportCompleted] = useState(false);
  const exportedFileRef = useRef<File | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [maskReadyTick, setMaskReadyTick] = useState(0);

  // Warm up on-device AI Body-Skin & Face-Skin segmentation once
  useEffect(() => {
    let active = true;
    preloadBodySegmenter().then((ready) => {
      if (active && ready) {
        setMaskReadyTick((t) => t + 1);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Load image when mediaType === 'image'
  useEffect(() => {
    if (mediaType !== 'image' || !sourceUrl) {
      setSourceImage(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setSourceImage(img);
    img.src = sourceUrl;
  }, [mediaType, sourceUrl]);

  // Reset edits when media changes (enable smooth video defaults automatically for videos)
  useEffect(() => {
    const base = createDefaultEditState();
    if (mediaType === 'video') {
      base.video = {
        ...DEFAULT_VIDEO_SETTINGS,
        motionSmoothing: 80,
        stabilize: 25,
        targetFps: 60,
      };
    }
    setEditState(base);
    setActiveTool('smooth');
    setActiveSmoothControl(null);
    setIsPlaying(false);
    setIsPreviewOriginal(false);
    setIsSplitPreview(false);
    setSplitPercent(50);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setUndoStack([]);
    setRedoStack([]);
    pendingSliderUndoRef.current = null;
    sessionHistoryIdRef.current =
      historySessionId || `edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    hasEditedRef.current = false;
    setEditInteractionTick(0);
    workspaceRef.current.hasPrevFrame = false;
    workspaceRef.current.hasCurrFrame = false;
    workspaceRef.current.lastVideoTimeSec = -1;
    workspaceRef.current.bodySkinMask = null;
    workspaceRef.current.maskSourceKey = '';
    workspaceRef.current.maskVideoTimeSec = -1;
  }, [mediaType, sourceUrl, historySessionId]);

  const commitHistorySnapshot = useCallback(
    (stateSnapshot: EditState) => {
      if (!onSaveHistory) return;
      const thumb = captureCanvasThumbnail(canvasRef.current);
      if (!thumb) return;
      onSaveHistory({
        id: sessionHistoryIdRef.current,
        mediaType,
        fileName,
        summary: buildEditSummary(stateSnapshot, mediaType),
        thumbnailUrl: thumb,
        sourceUrl,
        presetId: stateSnapshot.presetId || 'natural',
      });
    },
    [onSaveHistory, mediaType, fileName, sourceUrl]
  );

  // Debounced auto-save to editing history whenever user modifies an edit control
  useEffect(() => {
    if (!hasEditedRef.current || editInteractionTick === 0) return;
    const timer = window.setTimeout(() => {
      commitHistorySnapshot(editState);
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [editInteractionTick, editState, commitHistorySnapshot]);

  const commitLatestRef = useRef<() => void>(() => {});
  commitLatestRef.current = () => {
    if (hasEditedRef.current) {
      commitHistorySnapshot(editStateRef.current);
    }
  };

  // Flush edited project snapshot even if user switches bottom nav tabs directly
  useEffect(() => {
    return () => {
      commitLatestRef.current();
    };
  }, []);

  // Keep video playback speed synced
  useEffect(() => {
    const vid = videoElRef.current;
    if (vid && mediaType === 'video') {
      vid.playbackRate = editState.video.speed;
    }
  }, [mediaType, editState.video.speed]);

  const workingImageCanvas = useMemo(() => {
    if (mediaType !== 'image' || !sourceImage || !sourceImage.naturalWidth) return null;
    const maxDim = 1080;
    const scale = Math.min(1, maxDim / Math.max(sourceImage.naturalWidth, sourceImage.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sourceImage.naturalWidth * scale));
    c.height = Math.max(1, Math.round(sourceImage.naturalHeight * scale));
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sourceImage, 0, 0, c.width, c.height);
    }
    return c;
  }, [mediaType, sourceImage]);

  // Render image preview (and unedited original canvas when Split View is open)
  useEffect(() => {
    if (mediaType !== 'image' || !workingImageCanvas || !canvasRef.current) return;
    renderEditedCanvas(workingImageCanvas, canvasRef.current, editState, {
      applyCrop: true,
      includeFrame: false,
      skipPixelEffects: isPreviewOriginal && !isSplitPreview,
      workspace: workspaceRef.current,
    });
    if (isSplitPreview && originalCanvasRef.current) {
      renderEditedCanvas(workingImageCanvas, originalCanvasRef.current, editState, {
        applyCrop: true,
        includeFrame: false,
        skipPixelEffects: true,
      });
    }
  }, [mediaType, workingImageCanvas, editState, isPreviewOriginal, isSplitPreview, maskReadyTick]);

  // Render video frame helper
  const renderVideoFrame = useCallback(() => {
    const vid = videoElRef.current;
    const target = canvasRef.current;
    if (!vid || !target || !vid.videoWidth || !vid.videoHeight) return;

    if (!videoWorkCanvasRef.current) {
      videoWorkCanvasRef.current = document.createElement('canvas');
    }
    const workVid = videoWorkCanvasRef.current;
    const maxPrev = 860;
    const scale = Math.min(1, maxPrev / Math.max(vid.videoWidth, vid.videoHeight));
    const w = Math.max(2, Math.round(vid.videoWidth * scale));
    const h = Math.max(2, Math.round(vid.videoHeight * scale));
    if (workVid.width !== w || workVid.height !== h) {
      workVid.width = w;
      workVid.height = h;
    }
    const wCtx = workVid.getContext('2d');
    if (wCtx) wCtx.drawImage(vid, 0, 0, w, h);

    renderEditedCanvas(workVid, target, editState, {
      applyCrop: true,
      includeFrame: false,
      skipPixelEffects: isPreviewOriginal && !isSplitPreview,
      isVideoFrame: true,
      stabilizeTimeSec: vid.currentTime,
      workspace: workspaceRef.current,
    });

    if (isSplitPreview && originalCanvasRef.current) {
      renderEditedCanvas(workVid, originalCanvasRef.current, editState, {
        applyCrop: true,
        includeFrame: false,
        skipPixelEffects: true,
        isVideoFrame: true,
      });
    }
  }, [editState, isPreviewOriginal, isSplitPreview]);

  // Video playback loop
  useEffect(() => {
    if (mediaType !== 'video') return;
    const vid = videoElRef.current;
    if (!vid) return;

    let rafId = 0;
    const tick = () => {
      renderVideoFrame();
      if (!vid.paused && !vid.ended) {
        rafId = requestAnimationFrame(tick);
      }
    };
    if (isPlaying) {
      rafId = requestAnimationFrame(tick);
    } else {
      renderVideoFrame();
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [mediaType, isPlaying, renderVideoFrame, maskReadyTick]);

  const clampPanForZoom = useCallback((nx: number, ny: number, z: number) => {
    if (z <= 1.01) return { x: 0, y: 0 };
    const stage = previewStageRef.current;
    const maxX = stage ? (stage.clientWidth * (z - 1)) / 2 : 160 * (z - 1);
    const maxY = stage ? (stage.clientHeight * (z - 1)) / 2 : 200 * (z - 1);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  }, []);

  const applyZoomLevel = useCallback(
    (nextZoom: number) => {
      const clamped = Math.max(1, Math.min(4, Number(nextZoom.toFixed(2))));
      setZoom(clamped);
      setPan((prev) => clampPanForZoom(prev.x, prev.y, clamped));
    },
    [clampPanForZoom]
  );

  // Split divider drag listener
  useEffect(() => {
    if (!draggingSplit) return;
    const updateSplitFromX = (clientX: number) => {
      const stage = previewStageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width) return;
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.max(5, Math.min(95, Math.round(pct))));
    };
    const onMove = (e: PointerEvent) => updateSplitFromX(e.clientX);
    const onUp = () => setDraggingSplit(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingSplit]);

  const markEdited = useCallback(() => {
    hasEditedRef.current = true;
    setEditInteractionTick((t) => t + 1);
  }, []);

  const pushDiscreteUndo = useCallback((prevState: EditState) => {
    setUndoStack((prev) => [...prev.slice(-29), cloneEditState(prevState)]);
    setRedoStack([]);
  }, []);

  const beginSliderUndo = useCallback(() => {
    pendingSliderUndoRef.current = cloneEditState(editStateRef.current);
  }, []);

  const commitSliderUndo = useCallback(() => {
    const startSnap = pendingSliderUndoRef.current;
    pendingSliderUndoRef.current = null;
    if (startSnap && statesDiffer(startSnap, editStateRef.current)) {
      setUndoStack((prev) => [...prev.slice(-29), startSnap]);
      setRedoStack([]);
    }
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-29), cloneEditState(editStateRef.current)]);
      setEditState(target);
      markEdited();
      return prev.slice(0, -1);
    });
  }, [markEdited]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-29), cloneEditState(editStateRef.current)]);
      setEditState(target);
      markEdited();
      return prev.slice(0, -1);
    });
  }, [markEdited]);

  // Keyboard Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const togglePlay = () => {
    const vid = videoElRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.playbackRate = editState.video.speed;
      vid.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const handleSelectTool = (toolId: Exclude<BottomEditTool, 'smooth'>) => {
    setActiveTool((prev) => (prev === toolId ? 'smooth' : toolId));
    setActiveSmoothControl(null);
  };

  const updateAdj = (key: keyof EditState['adjustments'], val: number) => {
    markEdited();
    setEditState((prev) => ({
      ...prev,
      adjustments: { ...prev.adjustments, [key]: val },
    }));
  };

  const resetFaceAdjustments = () => {
    pushDiscreteUndo(editStateRef.current);
    markEdited();
    setEditState((prev) => ({
      ...prev,
      adjustments: {
        ...prev.adjustments,
        exposure: 0,
        shadows: 0,
        temperature: 0,
        contrast: 0,
        clarity: 0,
        vibrance: 0,
      },
    }));
  };

  const handleSelectCropRatio = (ratioId: AspectRatioKey, numeric: number | null) => {
    const srcW = mediaType === 'image' ? sourceImage?.naturalWidth || 0 : videoDims.width;
    const srcH = mediaType === 'image' ? sourceImage?.naturalHeight || 0 : videoDims.height;

    pushDiscreteUndo(editStateRef.current);

    if (!numeric || !srcW || !srcH) {
      markEdited();
      setEditState((prev) => ({
        ...prev,
        transform: {
          ...prev.transform,
          aspectRatio: 'free',
          crop: { x: 0, y: 0, width: 1, height: 1 },
        },
      }));
      return;
    }

    const base = getTransformedBaseSize(srcW, srcH, editState.transform.rotation90);
    const imgRatio = base.width / base.height;
    let normW = 1;
    let normH = 1;
    if (imgRatio > numeric) {
      normW = (numeric * base.height) / base.width;
    } else {
      normH = base.width / (numeric * base.height);
    }
    const crop: CropRect = {
      x: (1 - normW) / 2,
      y: (1 - normH) / 2,
      width: normW,
      height: normH,
    };
    markEdited();
    setEditState((prev) => ({
      ...prev,
      transform: { ...prev.transform, aspectRatio: ratioId, crop },
    }));
  };

  const handleSaveCustomLook = async () => {
    if (!onSaveCustomPreset) return;
    const trimmed = lookNameDraft.trim().slice(0, 40);
    if (!trimmed) {
      setLookSaveFeedback('Enter a name for your look.');
      return;
    }
    setSavingLook(true);
    setLookSaveFeedback(null);
    try {
      const a = editStateRef.current.adjustments;
      await onSaveCustomPreset({
        id: `look-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        presetId: editStateRef.current.presetId || 'original',
        adjustments: {
          denoise: Math.round(a.denoise),
          skinGlow: Math.round(a.skinGlow),
          autoTouch: Math.round(a.autoTouch),
          sharpen: Math.round(a.sharpen),
          teethWhiten: Math.round(a.teethWhiten),
          lipGlow: Math.round(a.lipGlow),
          exposure: Math.round(a.exposure),
          contrast: Math.round(a.contrast),
          shadows: Math.round(a.shadows),
          temperature: Math.round(a.temperature),
          clarity: Math.round(a.clarity),
          vibrance: Math.round(a.vibrance),
        },
      });
      setLookNameDraft('');
      setSaveLookOpen(false);
      setLookSaveFeedback(`Saved "${trimmed}"!`);
    } catch {
      setLookSaveFeedback('Could not save preset.');
    } finally {
      setSavingLook(false);
    }
  };

  const handleApplyCustomLook = (look: CustomLookPreset) => {
    pushDiscreteUndo(editStateRef.current);
    markEdited();
    const basePreset = PRESETS.find((p) => p.id === look.presetId);
    setEditState((p) => ({
      ...p,
      presetId: look.presetId,
      adjustments: {
        ...DEFAULT_ADJUSTMENTS,
        ...(basePreset?.adjustments || {}),
        ...look.adjustments,
      },
    }));
  };

  const waitProgressTick = (ms = 90) =>
    new Promise<void>((resolve) => window.setTimeout(resolve, ms));

  const triggerBlobDownload = (blob: Blob, downloadName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = downloadName;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const exportMedia = async () => {
    setShareNote(null);
    setExportCompleted(false);
    exportedFileRef.current = null;

    if (mediaType === 'image') {
      if (!sourceImage) return;
      setIsExporting(true);
      setExportProgress(8);
      try {
        await preloadBodySegmenter();
        setExportProgress(32);
        await waitProgressTick(110);

        const outCanvas = document.createElement('canvas');
        renderEditedCanvas(sourceImage, outCanvas, editState, {
          applyCrop: true,
          includeFrame: false,
        });
        setExportProgress(68);
        await waitProgressTick(110);

        const blob = await new Promise<Blob | null>((resolve) =>
          outCanvas.toBlob(resolve, 'image/png')
        );
        if (!blob) {
          throw new Error('Could not encode edited photo.');
        }

        setExportProgress(90);
        await waitProgressTick(90);

        const outFileName = `${fileName.replace(/\.[^.]+$/, '')}-twitest.png`;
        exportedFileRef.current = new File([blob], outFileName, { type: 'image/png' });
        triggerBlobDownload(blob, outFileName);
        commitHistorySnapshot(editState);

        setExportProgress(100);
        setExportCompleted(true);
        setShareNote('Photo exported 100% — choose an app to share!');
      } catch {
        setExportProgress(0);
        setShareNote('Could not export photo. Please try again.');
      } finally {
        setIsExporting(false);
      }
      return;
    }

    // Video export
    if (!sourceUrl) return;
    setIsExporting(true);
    setExportProgress(5);
    const hiddenVideo = document.createElement('video');
    hiddenVideo.crossOrigin = 'anonymous';
    hiddenVideo.src = sourceUrl;
    hiddenVideo.playsInline = true;
    hiddenVideo.muted = true;
    hiddenVideo.playbackRate = editState.video.speed;

    try {
      await preloadBodySegmenter();
      setExportProgress(12);
      await new Promise<void>((resolve, reject) => {
        hiddenVideo.onloadeddata = () => resolve();
        hiddenVideo.onerror = () => reject(new Error('Could not load video'));
      });
      const base = getTransformedBaseSize(
        hiddenVideo.videoWidth,
        hiddenVideo.videoHeight,
        editState.transform.rotation90
      );
      let outW = Math.max(16, Math.round(editState.transform.crop.width * base.width));
      let outH = Math.max(16, Math.round(editState.transform.crop.height * base.height));
      if (outW % 2 !== 0) outW++;
      if (outH % 2 !== 0) outH++;

      const expCanvas = document.createElement('canvas');
      expCanvas.width = outW;
      expCanvas.height = outH;
      const ws = createRenderWorkspace();
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

      const stream = expCanvas.captureStream(editState.video.targetFps);
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const done = new Promise<void>((res) => {
        recorder.onstop = () => res();
      });

      hiddenVideo.currentTime = 0;
      await new Promise<void>((res) => {
        hiddenVideo.onseeked = () => res();
      });

      recorder.start(100);
      await hiddenVideo.play();
      const dur = hiddenVideo.duration || videoDuration || 3;

      await new Promise<void>((resolve) => {
        const loop = () => {
          renderEditedCanvas(hiddenVideo, expCanvas, editState, {
            applyCrop: true,
            includeFrame: false,
            isVideoFrame: true,
            stabilizeTimeSec: hiddenVideo.currentTime,
            workspace: ws,
          });
          const pct = Math.min(95, Math.max(12, Math.round((hiddenVideo.currentTime / dur) * 95)));
          setExportProgress(pct);
          if (hiddenVideo.ended || hiddenVideo.currentTime >= dur - 0.04) {
            resolve();
            return;
          }
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });

      hiddenVideo.pause();
      recorder.stop();
      await done;

      const blob = new Blob(chunks, { type: mimeType });
      const outFileName = `${fileName.replace(/\.[^.]+$/, '')}-twitest-smooth.webm`;
      exportedFileRef.current = new File([blob], outFileName, { type: mimeType });
      triggerBlobDownload(blob, outFileName);
      commitHistorySnapshot(editState);

      setExportProgress(100);
      setExportCompleted(true);
      setShareNote('Video exported 100% — choose an app to share!');
    } catch {
      setExportProgress(0);
      setShareNote('Could not export video. Please try again.');
    } finally {
      hiddenVideo.src = '';
      setIsExporting(false);
    }
  };

  const handleShareToApp = async (app: string) => {
    const file = exportedFileRef.current;
    if (!file || !exportCompleted) return;
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    if (typeof nav.share === 'function') {
      try {
        if (!nav.canShare || nav.canShare({ files: [file] })) {
          await nav.share({
            files: [file],
            title: 'Edited with TwiTest',
            text: `Share via ${app}`,
          });
          setShareNote(`Shared to ${app}!`);
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    setShareNote(`Saved ${file.name} on your device — open ${app} to share it!`);
  };

  return (
    <div className="w-full max-w-md sm:max-w-lg mx-auto px-2 sm:px-4 pt-3 pb-6 space-y-3">
      {mediaType === 'video' && (
        <video
          ref={videoElRef}
          src={sourceUrl}
          crossOrigin="anonymous"
          playsInline
          loop
          muted={editState.video.muted}
          className="hidden"
          onLoadedMetadata={(e) => {
            setVideoDuration(e.currentTarget.duration || 0);
            setVideoDims({
              width: e.currentTarget.videoWidth,
              height: e.currentTarget.videoHeight,
            });
            e.currentTarget.playbackRate = editState.video.speed;
          }}
          onLoadedData={() => renderVideoFrame()}
        />
      )}

      {/* Top Bar: Back + Title + Undo/Redo + Export */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (hasEditedRef.current) {
              commitHistorySnapshot(editState);
            }
            onBack();
          }}
          aria-label="Back to Gallery"
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0 flex-1">
          <div className="text-sm sm:text-base font-extrabold text-white truncate">Studio Editor</div>
          <div className="text-[11px] text-white/80 truncate">{fileName}</div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            aria-label="Undo edit"
            className="min-h-[44px] min-w-[40px] rounded-2xl bg-white/20 hover:bg-white/30 disabled:opacity-40 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer disabled:cursor-default"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            aria-label="Redo edit"
            className="min-h-[44px] min-w-[40px] rounded-2xl bg-white/20 hover:bg-white/30 disabled:opacity-40 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer disabled:cursor-default"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShareNote(null);
              setExportProgress(0);
              setExportCompleted(false);
              exportedFileRef.current = null;
              setExportOpen(true);
            }}
            className="min-h-[44px] px-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            Export
          </button>
        </div>
      </div>

      {/* Phone-Screen Sized Preview Canvas Card */}
      <div className="rounded-3xl bg-white/95 p-1.5 sm:p-2 shadow-xl space-y-2.5">
        <div
          ref={previewStageRef}
          onWheel={(e) => {
            if (Math.abs(e.deltaY) < 1) return;
            e.preventDefault();
            applyZoomLevel(zoomRef.current + (e.deltaY < 0 ? 0.25 : -0.25));
          }}
          onPointerDown={(e) => {
            if (zoomRef.current <= 1.01) return;
            if ((e.target as HTMLElement).closest('button')) return;
            panDragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origPanX: panRef.current.x,
              origPanY: panRef.current.y,
            };
          }}
          onPointerMove={(e) => {
            const drag = panDragRef.current;
            if (!drag) return;
            const nx = drag.origPanX + (e.clientX - drag.startX);
            const ny = drag.origPanY + (e.clientY - drag.startY);
            setPan(clampPanForZoom(nx, ny, zoomRef.current));
          }}
          onPointerUp={() => {
            panDragRef.current = null;
          }}
          onPointerCancel={() => {
            panDragRef.current = null;
          }}
          onTouchStart={(e) => {
            if (e.touches.length === 2) {
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              pinchStartRef.current = {
                dist: Math.hypot(dx, dy) || 1,
                zoom: zoomRef.current,
              };
              panDragRef.current = null;
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2 && pinchStartRef.current) {
              e.preventDefault();
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              const dist = Math.hypot(dx, dy) || 1;
              const ratio = dist / pinchStartRef.current.dist;
              applyZoomLevel(pinchStartRef.current.zoom * ratio);
            }
          }}
          onTouchEnd={(e) => {
            if (e.touches.length < 2) {
              pinchStartRef.current = null;
            }
          }}
          className={`relative w-full h-[64dvh] min-h-[380px] max-h-[76dvh] rounded-2xl bg-slate-950 overflow-hidden flex items-center justify-center select-none touch-none ${
            zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          {/* Zoomed & Panned Media Layer */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
            className="relative w-full h-full flex items-center justify-center transition-transform duration-75"
          >
            <canvas
              ref={canvasRef}
              className="w-full h-full object-contain block pointer-events-none"
            />
            {isSplitPreview && (
              <canvas
                ref={originalCanvasRef}
                style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                className="absolute inset-0 w-full h-full object-contain block pointer-events-none"
              />
            )}
          </div>

          {/* Interactive Before / After Split Line & Drag Handle */}
          {isSplitPreview && (
            <>
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 text-white text-[10px] font-bold pointer-events-none">
                Before
              </div>
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-black/65 text-pink-300 text-[10px] font-bold pointer-events-none">
                After
              </div>
              <div
                style={{ left: `${splitPercent}%` }}
                className="absolute inset-y-0 -translate-x-1/2 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.75)] pointer-events-none z-10"
              />
              <button
                type="button"
                aria-label="Drag Before and After split slider"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDraggingSplit(true);
                }}
                style={{ left: `${splitPercent}%` }}
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-slate-900 shadow-lg border-2 border-purple-500 flex items-center justify-center cursor-ew-resize touch-none z-20"
              >
                <Columns2 className="w-4 h-4 text-purple-700" />
              </button>
            </>
          )}

          {/* Top-right Zoom Controls */}
          <div className="absolute top-3 right-3 flex items-center gap-1 rounded-xl bg-black/65 backdrop-blur-xs p-1 z-20">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoom <= 1}
              onClick={() => applyZoomLevel(zoom - 0.5)}
              className="w-7 h-7 rounded-lg hover:bg-white/15 disabled:opacity-35 text-white flex items-center justify-center cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={() => applyZoomLevel(1)}
              className="px-1.5 h-7 rounded-lg hover:bg-white/15 text-white text-[11px] font-mono-tabular font-bold cursor-pointer"
            >
              {zoom.toFixed(1)}x
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoom >= 4}
              onClick={() => applyZoomLevel(zoom + 0.5)}
              className="w-7 h-7 rounded-lg hover:bg-white/15 disabled:opacity-35 text-white flex items-center justify-center cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Bottom-right Compare Controls: Split Slider & Before/After */}
          <div className="absolute bottom-3 right-3 flex items-center gap-1.5 z-20">
            <button
              type="button"
              onClick={() => {
                setIsSplitPreview((v) => !v);
                setIsPreviewOriginal(false);
              }}
              aria-pressed={isSplitPreview}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold backdrop-blur-xs cursor-pointer select-none inline-flex items-center gap-1.5 transition-colors ${
                isSplitPreview
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'bg-black/75 hover:bg-black/90 text-white'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              Split
            </button>

            <button
              type="button"
              onClick={() => {
                setIsSplitPreview(false);
                setIsPreviewOriginal((v) => !v);
              }}
              aria-pressed={isPreviewOriginal && !isSplitPreview}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold backdrop-blur-xs cursor-pointer select-none inline-flex items-center gap-1.5 transition-colors ${
                isPreviewOriginal && !isSplitPreview
                  ? 'bg-pink-500 text-white shadow-md'
                  : 'bg-black/75 hover:bg-black/90 text-white'
              }`}
            >
              <span className={isPreviewOriginal && !isSplitPreview ? 'underline' : 'text-pink-300'}>
                {isPreviewOriginal && !isSplitPreview ? 'Before' : 'After'}
              </span>
            </button>
          </div>

          {mediaType === 'video' && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="absolute bottom-3 left-3 min-h-[40px] px-3.5 rounded-xl bg-black/70 hover:bg-black/85 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs cursor-pointer z-20"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause' : 'Play Smooth Preview'}
            </button>
          )}
        </div>

        {/* Quick Crop Aspect Selector */}
        <div className="flex items-center justify-between gap-2 flex-wrap px-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Crop className="w-3.5 h-3.5 text-purple-600" />
            Crop Ratio
          </span>
          <div className="flex items-center gap-1.5">
            {CROP_RATIOS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectCropRatio(c.id, c.ratio)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  editState.transform.aspectRatio === c.id
                    ? 'bg-purple-600 text-white'
                    : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Tool Controls Card */}
      <div className="rounded-3xl bg-white/95 text-slate-900 p-4 sm:p-5 shadow-xl space-y-4">
        {activeTool === 'smooth' && (
          <div className="space-y-3.5">

            {/* Show all 6 beauty circles when none is open; when one is entered, hide the others and show its slider */}
            {!activeSmoothControl ? (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-2 gap-y-3 pt-1">
                {SMOOTH_CONTROLS.map((ctrl) => {
                  const val = editState.adjustments[ctrl.key];
                  const Icon = ctrl.icon;
                  return (
                    <button
                      key={ctrl.key}
                      type="button"
                      onClick={() => setActiveSmoothControl(ctrl.key)}
                      className="flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <div
                        className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-all ${
                          val > 0
                            ? 'bg-gradient-to-br from-pink-500 to-purple-600 text-white shadow-md'
                            : 'bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] leading-tight text-center font-bold text-slate-700">
                        {ctrl.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              (() => {
                const selectedCtrl = SMOOTH_CONTROLS.find((c) => c.key === activeSmoothControl);
                if (!selectedCtrl) return null;
                const currentVal = editState.adjustments[selectedCtrl.key];
                const SelectedIcon = selectedCtrl.icon;
                return (
                  <div className="rounded-2xl bg-purple-50/75 border border-purple-100 px-3.5 py-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveSmoothControl(null)}
                          aria-label="Back to Smooth tools"
                          className="w-8 h-8 rounded-full bg-white hover:bg-purple-100 border border-purple-200 text-purple-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 text-white flex items-center justify-center shrink-0">
                          <SelectedIcon className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-extrabold text-slate-900">
                          {selectedCtrl.label}
                        </span>
                      </div>
                      <span className="text-xs font-mono-tabular font-bold text-purple-700">
                        {currentVal}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={currentVal}
                      onPointerDown={beginSliderUndo}
                      onTouchStart={beginSliderUndo}
                      onPointerUp={commitSliderUndo}
                      onTouchEnd={commitSliderUndo}
                      onBlur={commitSliderUndo}
                      onChange={(e) => updateAdj(selectedCtrl.key, Number(e.target.value))}
                      className="twi-slider"
                    />
                    {selectedCtrl.hint && (
                      <div className="text-[11px] text-slate-400">{selectedCtrl.hint}</div>
                    )}
                  </div>
                );
              })()
            )}

            {mediaType === 'video' && (
              <>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>60fps Motion Smoothing</span>
                    <span className="font-mono-tabular text-purple-700">
                      {editState.video.motionSmoothing}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={editState.video.motionSmoothing}
                    onPointerDown={beginSliderUndo}
                    onTouchStart={beginSliderUndo}
                    onPointerUp={commitSliderUndo}
                    onTouchEnd={commitSliderUndo}
                    onBlur={commitSliderUndo}
                    onChange={(e) => {
                      markEdited();
                      setEditState((p) => ({
                        ...p,
                        video: { ...p.video, motionSmoothing: Number(e.target.value) },
                      }));
                    }}
                    className="twi-slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Steady Cam Stabilization</span>
                    <span className="font-mono-tabular text-purple-700">
                      {editState.video.stabilize}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={editState.video.stabilize}
                    onPointerDown={beginSliderUndo}
                    onTouchStart={beginSliderUndo}
                    onPointerUp={commitSliderUndo}
                    onTouchEnd={commitSliderUndo}
                    onBlur={commitSliderUndo}
                    onChange={(e) => {
                      markEdited();
                      setEditState((p) => ({
                        ...p,
                        video: { ...p.video, stabilize: Number(e.target.value) },
                      }));
                    }}
                    className="twi-slider"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-700">Playback Flow</span>
                  <div className="flex items-center gap-1.5">
                    {([0.5, 0.75, 1, 1.25] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => {
                          pushDiscreteUndo(editStateRef.current);
                          markEdited();
                          setEditState((p) => ({
                            ...p,
                            video: { ...p.video, speed: spd },
                          }));
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          editState.video.speed === spd
                            ? 'bg-purple-600 text-white'
                            : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {activeTool === 'filters' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTool('smooth')}
                  aria-label="Back to beauty circles"
                  className="w-8 h-8 rounded-full bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="text-sm font-extrabold text-slate-900">Color Filters</div>
              </div>

              {onSaveCustomPreset && (
                <button
                  type="button"
                  onClick={() => {
                    setLookSaveFeedback(null);
                    setSaveLookOpen((v) => !v);
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-purple-600" />
                  Save Look
                </button>
              )}
            </div>

            {saveLookOpen && (
              <div className="rounded-2xl bg-purple-50/80 border border-purple-100 p-3 flex items-center gap-2">
                <input
                  type="text"
                  value={lookNameDraft}
                  maxLength={32}
                  onChange={(e) => setLookNameDraft(e.target.value)}
                  placeholder="Name this look (e.g. Golden Glow)"
                  className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-white border border-purple-200 text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-purple-400"
                />
                <button
                  type="button"
                  disabled={savingLook}
                  onClick={handleSaveCustomLook}
                  className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-pink-500 to-purple-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {savingLook ? 'Saving…' : 'Save'}
                </button>
              </div>
            )}

            {lookSaveFeedback && (
              <div className="text-[11px] font-bold text-purple-700 px-1">
                {lookSaveFeedback}
              </div>
            )}

            {customPresets.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-500 px-0.5">
                  My Saved Looks
                </div>
                <div className="flex flex-wrap gap-2">
                  {customPresets.map((look) => (
                    <div
                      key={look.id}
                      className="inline-flex items-center rounded-2xl bg-pink-50 border border-pink-200 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => handleApplyCustomLook(look)}
                        className="min-h-[38px] pl-3 pr-2 py-1.5 text-xs font-bold text-pink-900 hover:bg-pink-100 transition-colors cursor-pointer"
                      >
                        {look.name}
                      </button>
                      {onDeleteCustomPreset && (
                        <button
                          type="button"
                          aria-label={`Delete saved look ${look.name}`}
                          onClick={() => onDeleteCustomPreset(look.id)}
                          className="min-h-[38px] pr-2.5 pl-1 text-pink-700 hover:text-rose-700 cursor-pointer flex items-center"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    pushDiscreteUndo(editStateRef.current);
                    markEdited();
                    setEditState((p) => ({
                      ...p,
                      presetId: preset.id,
                      adjustments: {
                        ...DEFAULT_ADJUSTMENTS,
                        denoise: p.adjustments.denoise,
                        skinGlow: p.adjustments.skinGlow,
                        autoTouch: p.adjustments.autoTouch,
                        sharpen: p.adjustments.sharpen,
                        teethWhiten: p.adjustments.teethWhiten,
                        lipGlow: p.adjustments.lipGlow,
                        ...preset.adjustments,
                      },
                    }));
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-2xl text-xs font-bold border transition-colors cursor-pointer ${
                    editState.presetId === preset.id
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : 'bg-purple-50 border-purple-100 text-purple-900 hover:bg-purple-100'
                  }`}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTool === 'face' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTool('smooth')}
                  aria-label="Back to beauty circles"
                  className="w-8 h-8 rounded-full bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="text-sm font-extrabold text-slate-900">Face &amp; Lighting</div>
              </div>
              <button
                type="button"
                onClick={resetFaceAdjustments}
                className="min-h-[36px] px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Face
              </button>
            </div>
            {(
              [
                { key: 'exposure', label: 'Brightness', min: -60, max: 60 },
                { key: 'shadows', label: 'Face Glow', min: -40, max: 60 },
                { key: 'temperature', label: 'Warmth', min: -60, max: 60 },
                { key: 'contrast', label: 'Contrast', min: -50, max: 60 },
                { key: 'clarity', label: 'Clear Detail', min: 0, max: 100 },
                { key: 'vibrance', label: 'Color Pop', min: -50, max: 60 },
              ] as const
            ).map((s) => (
              <div key={s.key} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{s.label}</span>
                  <span className="font-mono-tabular text-purple-700">
                    {editState.adjustments[s.key]}
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={editState.adjustments[s.key]}
                  onPointerDown={beginSliderUndo}
                  onTouchStart={beginSliderUndo}
                  onPointerUp={commitSliderUndo}
                  onTouchEnd={commitSliderUndo}
                  onBlur={commitSliderUndo}
                  onChange={(e) => updateAdj(s.key, Number(e.target.value))}
                  className="twi-slider"
                />
              </div>
            ))}
          </div>
        )}

        {/* Bottom Tools Bar: Filters & Face */}
        <div className="pt-2 border-t border-purple-100 grid grid-cols-2 gap-2">
          {TOOL_TABS.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => handleSelectTool(tool.id)}
                className={`min-h-[52px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-b from-pink-500 to-purple-600 text-white shadow-md'
                    : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[11px] font-bold">{tool.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Export & Share Sheet */}
      {exportOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6"
          onClick={() => !isExporting && setExportOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">
                {exportCompleted ? 'Exported & Ready to Share' : 'Export Media'}
              </h2>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setExportOpen(false)}
                aria-label="Close export modal"
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(isExporting || exportCompleted) && (
              <div className="flex flex-col items-center justify-center py-2 space-y-2.5">
                <div className="relative w-24 h-24 flex items-center justify-center">
                  <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                    <circle
                      cx="48"
                      cy="48"
                      r="40"
                      fill="none"
                      stroke="#f3e8ff"
                      strokeWidth="8"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r="40"
                      fill="none"
                      stroke="url(#exportProgressGrad)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 40}
                      strokeDashoffset={2 * Math.PI * 40 * (1 - exportProgress / 100)}
                      className="transition-all duration-200"
                    />
                    <defs>
                      <linearGradient id="exportProgressGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ec4899" />
                        <stop offset="100%" stopColor="#9333ea" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-extrabold font-mono-tabular text-slate-900">
                      {exportProgress}%
                    </span>
                    {exportCompleted && (
                      <Check className="w-4 h-4 text-emerald-600 -mt-0.5" />
                    )}
                  </div>
                </div>
                <p className="text-xs font-bold text-slate-600">
                  {exportCompleted
                    ? mediaType === 'video'
                      ? 'Video fully exported (100%)'
                      : 'Photo fully exported (100%)'
                    : mediaType === 'video'
                      ? 'Exporting smooth video…'
                      : 'Exporting photo…'}
                </p>
              </div>
            )}

            {!exportCompleted ? (
              <button
                type="button"
                disabled={isExporting}
                onClick={exportMedia}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-pink-500 to-purple-600 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {isExporting
                  ? `Exporting (${exportProgress}%)…`
                  : mediaType === 'video'
                    ? 'Download Smooth Video'
                    : 'Download Edited Photo'}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-bold text-slate-500 text-center">
                  Share to App
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(['WhatsApp', 'Instagram', 'TikTok', 'CapCut'] as const).map((app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => handleShareToApp(app)}
                      className="min-h-[48px] px-4 py-3 rounded-2xl bg-purple-50 hover:bg-purple-100 text-purple-900 font-bold text-sm transition-colors cursor-pointer"
                    >
                      {app}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {shareNote && (
              <p className="text-xs font-semibold text-purple-700 text-center">{shareNote}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
