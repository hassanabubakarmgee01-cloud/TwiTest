import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  Redo2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  computeHistogram,
  createRenderWorkspace,
  renderEditedCanvas,
} from '../engine/imagePipeline';
import {
  AspectRatioKey,
  BrushPoint,
  BrushStroke,
  CropRect,
  EditState,
  EditorTool,
  HistogramData,
  MediaType,
} from '../types/editor';

interface CanvasStageProps {
  mediaType: MediaType;
  sourceImage: HTMLImageElement | null;
  sourceVideoUrl: string;
  fileName: string;
  editState: EditState;
  activeTool: EditorTool;
  isComparing: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateCrop: (crop: CropRect, commit?: boolean) => void;
  onAddStroke: (stroke: BrushStroke) => void;
  brushColor: string;
  brushSize: number;
  brushOpacity: number;
  brushMode: 'draw' | 'erase';
  selectedTextId: string | null;
  onSelectText: (id: string | null) => void;
  onMoveText: (id: string, x: number, y: number, commit?: boolean) => void;
  onHistogramUpdate: (data: HistogramData) => void;
  onDropFile: (file: File) => void;
  onTriggerUpload: () => void;
  onVideoLoaded: (duration: number, dims: { width: number; height: number }) => void;
  onUpdateVideoSettings: (patch: Partial<EditState['video']>, commit?: boolean) => void;
}

const ASPECT_VALUES: Record<AspectRatioKey, number | null> = {
  free: null,
  '1:1': 1,
  '4:3': 4 / 3,
  '3:4': 3 / 4,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '3:2': 3 / 2,
};

type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

function formatTimecode(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = rem.toFixed(1).padStart(4, '0');
  return `${mm}:${ss}`;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  mediaType,
  sourceImage,
  sourceVideoUrl,
  fileName,
  editState,
  activeTool,
  isComparing,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onUpdateCrop,
  onAddStroke,
  brushColor,
  brushSize,
  brushOpacity,
  brushMode,
  selectedTextId,
  onSelectText,
  onMoveText,
  onHistogramUpdate,
  onDropFile,
  onTriggerUpload,
  onVideoLoaded,
  onUpdateVideoSettings,
}) => {
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const editedCanvasRef = useRef<HTMLCanvasElement>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayWrapperRef = useRef<HTMLDivElement>(null);
  const videoElRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const renderWorkspaceRef = useRef(createRenderWorkspace());
  const videoWorkCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 900, height: 640 });
  const [renderedSize, setRenderedSize] = useState({ width: 0, height: 0 });
  const [liveStroke, setLiveStroke] = useState<BrushStroke | null>(null);

  // Video playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoDims, setVideoDims] = useState({ width: 0, height: 0 });

  // Build downscaled working canvas for crisp 60fps interactive photo grading
  const workingImageCanvas = useMemo(() => {
    if (mediaType !== 'image' || !sourceImage || !sourceImage.naturalWidth) return null;
    const maxDim = 1280;
    const natW = sourceImage.naturalWidth;
    const natH = sourceImage.naturalHeight;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(natW * scale));
    c.height = Math.max(1, Math.round(natH * scale));
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sourceImage, 0, 0, c.width, c.height);
    }
    return c;
  }, [mediaType, sourceImage]);

  // Measure available stage size
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Merge committed strokes with any active in-progress stroke
  const effectiveEditState = useMemo<EditState>(() => {
    if (!liveStroke) return editState;
    return {
      ...editState,
      strokes: [...editState.strokes, liveStroke],
    };
  }, [editState, liveStroke]);

  // Render helper for a single video frame onto preview canvas
  const renderCurrentVideoFrame = useCallback(
    (updateHist = false) => {
      const vid = videoElRef.current;
      const target = editedCanvasRef.current;
      if (!vid || !target || !vid.videoWidth || !vid.videoHeight) return;

      // Downscale preview video frame to max 960px for responsive real-time sharpening & denoising
      if (!videoWorkCanvasRef.current) {
        videoWorkCanvasRef.current = document.createElement('canvas');
      }
      const workVid = videoWorkCanvasRef.current;
      const maxPrev = 960;
      const scale = Math.min(1, maxPrev / Math.max(vid.videoWidth, vid.videoHeight));
      const w = Math.max(2, Math.round(vid.videoWidth * scale));
      const h = Math.max(2, Math.round(vid.videoHeight * scale));
      if (workVid.width !== w || workVid.height !== h) {
        workVid.width = w;
        workVid.height = h;
      }
      const wCtx = workVid.getContext('2d');
      if (wCtx) {
        wCtx.drawImage(vid, 0, 0, w, h);
      }

      const isCropping = activeTool === 'crop';
      renderEditedCanvas(workVid, target, effectiveEditState, {
        applyCrop: !isCropping,
        includeFrame: !isCropping,
        isVideoFrame: true,
        stabilizeTimeSec: vid.currentTime,
        workspace: renderWorkspaceRef.current,
      });

      setRenderedSize((prev) =>
        prev.width === target.width && prev.height === target.height
          ? prev
          : { width: target.width, height: target.height }
      );

      if (updateHist) {
        onHistogramUpdate(computeHistogram(target));
      }

      if (isComparing && originalCanvasRef.current) {
        renderEditedCanvas(workVid, originalCanvasRef.current, effectiveEditState, {
          applyCrop: !isCropping,
          includeFrame: false,
          skipPixelEffects: true,
        });
      }
    },
    [activeTool, effectiveEditState, isComparing, onHistogramUpdate]
  );

  // Sync video element properties (speed, mute, new source reset)
  useEffect(() => {
    if (mediaType !== 'video') {
      setIsPlaying(false);
      return;
    }
    const vid = videoElRef.current;
    if (!vid) return;
    vid.playbackRate = editState.video.speed;
    vid.muted = editState.video.muted;
  }, [mediaType, editState.video.speed, editState.video.muted]);

  useEffect(() => {
    if (mediaType === 'video' && sourceVideoUrl) {
      setIsPlaying(false);
      setVideoTime(0);
      renderWorkspaceRef.current.hasPrevFrame = false;
    }
  }, [mediaType, sourceVideoUrl]);

  // Video playback animation loop
  useEffect(() => {
    if (mediaType !== 'video') return;
    const vid = videoElRef.current;
    if (!vid) return;

    let rafId = 0;
    let lastHistTime = 0;

    const tick = (now: number) => {
      const trimStart = editState.video.trimStart;
      const trimEnd =
        editState.video.trimEnd > trimStart ? editState.video.trimEnd : vid.duration || 0;

      if (trimEnd > 0 && vid.currentTime >= trimEnd) {
        vid.currentTime = trimStart;
      }

      setVideoTime(vid.currentTime);
      const shouldUpdateHist = now - lastHistTime > 180;
      if (shouldUpdateHist) lastHistTime = now;
      renderCurrentVideoFrame(shouldUpdateHist);

      if (!vid.paused && !vid.ended) {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isPlaying) {
      rafId = requestAnimationFrame(tick);
    } else {
      renderCurrentVideoFrame(true);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    mediaType,
    isPlaying,
    editState.video.trimStart,
    editState.video.trimEnd,
    renderCurrentVideoFrame,
  ]);

  // Render Image canvases whenever photo state updates
  useEffect(() => {
    if (mediaType !== 'image' || !workingImageCanvas || !editedCanvasRef.current) return;
    const isCropping = activeTool === 'crop';

    renderEditedCanvas(workingImageCanvas, editedCanvasRef.current, effectiveEditState, {
      applyCrop: !isCropping,
      includeFrame: !isCropping,
      workspace: renderWorkspaceRef.current,
    });

    setRenderedSize({
      width: editedCanvasRef.current.width,
      height: editedCanvasRef.current.height,
    });

    if (!liveStroke) {
      onHistogramUpdate(computeHistogram(editedCanvasRef.current));
    }

    if (isComparing && originalCanvasRef.current) {
      renderEditedCanvas(workingImageCanvas, originalCanvasRef.current, effectiveEditState, {
        applyCrop: !isCropping,
        includeFrame: false,
        skipPixelEffects: true,
      });
    }
  }, [
    mediaType,
    workingImageCanvas,
    effectiveEditState,
    activeTool,
    isComparing,
    liveStroke,
    onHistogramUpdate,
  ]);

  // Spacebar toggles play/pause when editing video
  useEffect(() => {
    if (mediaType !== 'video') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        const vid = videoElRef.current;
        if (!vid) return;
        if (vid.paused) {
          const trimStart = editState.video.trimStart;
          const trimEnd =
            editState.video.trimEnd > trimStart ? editState.video.trimEnd : vid.duration;
          if (vid.currentTime < trimStart || vid.currentTime >= trimEnd - 0.05) {
            vid.currentTime = trimStart;
          }
          vid.play().then(() => setIsPlaying(true)).catch(() => {});
        } else {
          vid.pause();
          setIsPlaying(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mediaType, editState.video.trimStart, editState.video.trimEnd]);

  const togglePlay = () => {
    const vid = videoElRef.current;
    if (!vid) return;
    if (vid.paused) {
      const trimStart = editState.video.trimStart;
      const trimEnd =
        editState.video.trimEnd > trimStart ? editState.video.trimEnd : vid.duration;
      if (vid.currentTime < trimStart || vid.currentTime >= trimEnd - 0.05) {
        vid.currentTime = trimStart;
      }
      vid.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  // Compute CSS display dimensions inside the stage
  const displayBox = useMemo(() => {
    if (!renderedSize.width || !renderedSize.height) {
      return { width: 0, height: 0, effectiveZoom: 1 };
    }
    const padX = 56;
    const padY = mediaType === 'video' ? 148 : 88;
    const availW = Math.max(200, stageSize.width - padX);
    const availH = Math.max(200, stageSize.height - padY);
    const fitScale = Math.min(availW / renderedSize.width, availH / renderedSize.height, 1.5);
    const scale = zoom === 'fit' ? fitScale : zoom;

    return {
      width: Math.round(renderedSize.width * scale),
      height: Math.round(renderedSize.height * scale),
      effectiveZoom: scale,
    };
  }, [renderedSize, stageSize, zoom, mediaType]);

  // Split comparison dragging
  useEffect(() => {
    if (!isDraggingSplit) return;
    const onMove = (e: PointerEvent) => {
      const box = overlayWrapperRef.current?.getBoundingClientRect();
      if (!box) return;
      const pct = ((e.clientX - box.left) / box.width) * 100;
      setSplitPercent(Math.max(2, Math.min(98, pct)));
    };
    const onUp = () => setIsDraggingSplit(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isDraggingSplit]);

  // Crop dragging logic
  const cropDragRef = useRef<{
    handle: CropHandle;
    startX: number;
    startY: number;
    startCrop: CropRect;
  } | null>(null);

  const handleCropPointerDown = (handle: CropHandle, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    cropDragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...editState.transform.crop },
    };
  };

  useEffect(() => {
    if (activeTool !== 'crop') return;
    const onMove = (e: PointerEvent) => {
      const drag = cropDragRef.current;
      const box = overlayWrapperRef.current?.getBoundingClientRect();
      if (!drag || !box) return;

      const dx = (e.clientX - drag.startX) / box.width;
      const dy = (e.clientY - drag.startY) / box.height;
      const s = drag.startCrop;
      const minSize = 0.08;
      const targetAspect = ASPECT_VALUES[editState.transform.aspectRatio];
      const canvasRatio = box.width / Math.max(1, box.height);

      let next: CropRect = { ...s };

      if (drag.handle === 'move') {
        next.x = Math.max(0, Math.min(1 - s.width, s.x + dx));
        next.y = Math.max(0, Math.min(1 - s.height, s.y + dy));
      } else {
        let left = s.x;
        let top = s.y;
        let right = s.x + s.width;
        let bottom = s.y + s.height;

        if (drag.handle.includes('w')) left = Math.max(0, Math.min(right - minSize, s.x + dx));
        if (drag.handle.includes('e')) right = Math.min(1, Math.max(left + minSize, s.x + s.width + dx));
        if (drag.handle.includes('n')) top = Math.max(0, Math.min(bottom - minSize, s.y + dy));
        if (drag.handle.includes('s')) bottom = Math.min(1, Math.max(top + minSize, s.y + s.height + dy));

        let w = right - left;
        let h = bottom - top;

        if (targetAspect !== null) {
          const desiredH = (w * canvasRatio) / targetAspect;
          if (drag.handle === 'n' || drag.handle === 's') {
            w = (h * targetAspect) / canvasRatio;
            if (left + w > 1) {
              w = 1 - left;
              h = (w * canvasRatio) / targetAspect;
            }
          } else {
            h = desiredH;
            if (top + h > 1) {
              h = 1 - top;
              w = (h * targetAspect) / canvasRatio;
            }
          }
          if (drag.handle.includes('w')) left = right - w;
          if (drag.handle.includes('n')) top = bottom - h;
        }

        next = {
          x: Math.max(0, Math.min(1 - minSize, left)),
          y: Math.max(0, Math.min(1 - minSize, top)),
          width: Math.max(minSize, Math.min(1 - left, w)),
          height: Math.max(minSize, Math.min(1 - top, h)),
        };
      }

      onUpdateCrop(next, false);
    };

    const onUp = () => {
      if (cropDragRef.current) {
        cropDragRef.current = null;
        onUpdateCrop(editState.transform.crop, true);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeTool, editState.transform.aspectRatio, editState.transform.crop, onUpdateCrop]);

  // Brush drawing handlers
  const isDrawingRef = useRef(false);
  const currentPointsRef = useRef<BrushPoint[]>([]);

  const getNormalizedPoint = useCallback((clientX: number, clientY: number): BrushPoint | null => {
    const box = overlayWrapperRef.current?.getBoundingClientRect();
    if (!box) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - box.left) / box.width)),
      y: Math.max(0, Math.min(1, (clientY - box.top) / box.height)),
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (activeTool !== 'draw' || isComparing) return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    isDrawingRef.current = true;
    currentPointsRef.current = [pt];
    setLiveStroke({
      id: `stroke-${Date.now()}`,
      points: [pt],
      color: brushColor,
      size: brushSize,
      opacity: brushOpacity,
      mode: brushMode,
    });
  };

  useEffect(() => {
    if (activeTool !== 'draw') return;
    const onMove = (e: PointerEvent) => {
      if (!isDrawingRef.current) return;
      const pt = getNormalizedPoint(e.clientX, e.clientY);
      if (!pt) return;
      currentPointsRef.current = [...currentPointsRef.current, pt];
      setLiveStroke((prev) =>
        prev
          ? {
              ...prev,
              points: currentPointsRef.current,
            }
          : null
      );
    };
    const onUp = () => {
      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;
      const points = currentPointsRef.current;
      currentPointsRef.current = [];
      setLiveStroke(null);
      if (points.length > 0) {
        onAddStroke({
          id: `stroke-${Date.now()}`,
          points,
          color: brushColor,
          size: brushSize,
          opacity: brushOpacity,
          mode: brushMode,
        });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeTool, brushColor, brushSize, brushOpacity, brushMode, getNormalizedPoint, onAddStroke]);

  // Text layer dragging
  const textDragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (activeTool !== 'text') return;
    const onMove = (e: PointerEvent) => {
      const drag = textDragRef.current;
      const box = overlayWrapperRef.current?.getBoundingClientRect();
      if (!drag || !box) return;
      const dx = (e.clientX - drag.startX) / box.width;
      const dy = (e.clientY - drag.startY) / box.height;
      onMoveText(
        drag.id,
        Math.max(0.05, Math.min(0.95, drag.origX + dx)),
        Math.max(0.05, Math.min(0.95, drag.origY + dy)),
        false
      );
    };
    const onUp = () => {
      if (textDragRef.current) {
        const layer = editState.textLayers.find((l) => l.id === textDragRef.current?.id);
        if (layer) {
          onMoveText(layer.id, layer.x, layer.y, true);
        }
        textDragRef.current = null;
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeTool, editState.textLayers, onMoveText]);

  // Video timeline scrubbing & trim dragging
  const timelineDragRef = useRef<'seek' | 'trimStart' | 'trimEnd' | null>(null);

  const updateTimelineFromClientX = useCallback(
    (clientX: number, mode: 'seek' | 'trimStart' | 'trimEnd', commit = false) => {
      const bar = timelineRef.current?.getBoundingClientRect();
      const vid = videoElRef.current;
      if (!bar || !videoDuration) return;
      const pct = Math.max(0, Math.min(1, (clientX - bar.left) / bar.width));
      const t = Number((pct * videoDuration).toFixed(2));
      const curEnd =
        editState.video.trimEnd > editState.video.trimStart
          ? editState.video.trimEnd
          : videoDuration;

      if (mode === 'seek') {
        if (vid) {
          vid.currentTime = t;
          setVideoTime(t);
        }
      } else if (mode === 'trimStart') {
        const nextStart = Math.min(t, Math.max(0, curEnd - 0.3));
        onUpdateVideoSettings({ trimStart: nextStart }, commit);
        if (vid && vid.currentTime < nextStart) {
          vid.currentTime = nextStart;
          setVideoTime(nextStart);
        }
      } else if (mode === 'trimEnd') {
        const nextEnd = Math.max(t, Math.min(videoDuration, editState.video.trimStart + 0.3));
        onUpdateVideoSettings({ trimEnd: nextEnd }, commit);
        if (vid && vid.currentTime > nextEnd) {
          vid.currentTime = nextEnd;
          setVideoTime(nextEnd);
        }
      }
    },
    [videoDuration, editState.video.trimStart, editState.video.trimEnd, onUpdateVideoSettings]
  );

  useEffect(() => {
    if (mediaType !== 'video') return;
    const onMove = (e: PointerEvent) => {
      const mode = timelineDragRef.current;
      if (!mode) return;
      updateTimelineFromClientX(e.clientX, mode, false);
    };
    const onUp = (e: PointerEvent) => {
      const mode = timelineDragRef.current;
      if (!mode) return;
      timelineDragRef.current = null;
      if (mode === 'trimStart' || mode === 'trimEnd') {
        updateTimelineFromClientX(e.clientX, mode, true);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [mediaType, updateTimelineFromClientX]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('image/') || file.type.startsWith('video/'))) {
      onDropFile(file);
    }
  };

  const zoomStep = (delta: number) => {
    const current = zoom === 'fit' ? displayBox.effectiveZoom : zoom;
    const next = Math.max(0.2, Math.min(3, Number((current + delta).toFixed(2))));
    setZoom(next);
  };

  const hasMedia =
    (mediaType === 'image' && Boolean(sourceImage)) ||
    (mediaType === 'video' && Boolean(sourceVideoUrl));

  const naturalDims =
    mediaType === 'image'
      ? sourceImage
        ? `${sourceImage.naturalWidth} × ${sourceImage.naturalHeight} px`
        : 'No media'
      : videoDims.width
      ? `${videoDims.width} × ${videoDims.height} px · ${editState.video.targetFps} fps`
      : 'Loading video…';

  const effectiveTrimEnd =
    editState.video.trimEnd > editState.video.trimStart
      ? editState.video.trimEnd
      : videoDuration;
  const trimStartPct = videoDuration > 0 ? (editState.video.trimStart / videoDuration) * 100 : 0;
  const trimEndPct = videoDuration > 0 ? (effectiveTrimEnd / videoDuration) * 100 : 100;
  const playheadPct = videoDuration > 0 ? (videoTime / videoDuration) * 100 : 0;

  return (
    <div
      ref={stageContainerRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex-1 h-full bg-[#111113] flex flex-col items-center justify-center overflow-hidden select-none"
    >
      {/* Hidden Video Decoder Element */}
      {mediaType === 'video' && sourceVideoUrl && (
        <video
          ref={videoElRef}
          src={sourceVideoUrl}
          crossOrigin="anonymous"
          playsInline
          preload="auto"
          className="hidden"
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            const dur = vid.duration || 0;
            const dims = { width: vid.videoWidth, height: vid.videoHeight };
            setVideoDuration(dur);
            setVideoDims(dims);
            onVideoLoaded(dur, dims);
            vid.currentTime = 0;
          }}
          onSeeked={() => {
            if (!isPlaying) {
              setVideoTime(videoElRef.current?.currentTime || 0);
              renderCurrentVideoFrame(true);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
          }}
        />
      )}

      {/* Subtle darkroom dot grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage: 'radial-gradient(#27272A 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      {!hasMedia ? (
        <div className="relative z-10 max-w-md text-center px-6 py-10 rounded-xl border border-dashed border-zinc-700 bg-[#18181B]/80">
          <Upload className="w-8 h-8 text-zinc-400 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-zinc-100">Open a photo or video</h2>
          <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
            Drag and drop any JPG, PNG, WebP, MP4, or WebM file here to edit, smooth, and sharpen.
          </p>
          <button
            type="button"
            onClick={onTriggerUpload}
            className="mt-5 px-4 py-2 text-xs font-semibold text-zinc-950 bg-[#E5A93B] hover:bg-[#EEB64D] rounded-lg transition-colors cursor-pointer"
          >
            Choose Media File
          </button>
        </div>
      ) : (
        <div className="relative flex-1 w-full flex items-center justify-center overflow-auto p-6 kroma-scroll">
          <div
            ref={overlayWrapperRef}
            onPointerDown={handleCanvasPointerDown}
            style={{
              width: displayBox.width ? `${displayBox.width}px` : 'auto',
              height: displayBox.height ? `${displayBox.height}px` : 'auto',
            }}
            className={`relative shadow-[0_24px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/10 shrink-0 ${
              activeTool === 'draw' && !isComparing ? 'cursor-crosshair' : ''
            }`}
          >
            <canvas ref={editedCanvasRef} className="block w-full h-full" />

            {/* Split Before / After Original Canvas */}
            {isComparing && (
              <>
                <div
                  className="absolute inset-0 overflow-hidden pointer-events-none"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <canvas ref={originalCanvasRef} className="block w-full h-full" />
                </div>

                <div
                  role="slider"
                  aria-label="Before and after comparison divider"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(splitPercent)}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setIsDraggingSplit(true);
                  }}
                  style={{ left: `${splitPercent}%` }}
                  className="absolute top-0 bottom-0 w-0.5 bg-white/90 shadow-[0_0_8px_rgba(0,0,0,0.8)] cursor-ew-resize z-20"
                >
                  <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-zinc-950/90 border border-white/80 flex items-center justify-center shadow-lg">
                    <span className="text-[10px] font-mono text-white">↔</span>
                  </div>
                </div>

                <div className="pointer-events-none absolute top-3 left-3 px-2 py-0.5 bg-black/65 text-[11px] font-medium text-zinc-200 rounded-sm">
                  Original
                </div>
                <div className="pointer-events-none absolute top-3 right-3 px-2 py-0.5 bg-black/65 text-[11px] font-medium text-[#E5A93B] rounded-sm">
                  Enhanced
                </div>
              </>
            )}

            {/* Interactive Crop Overlay */}
            {activeTool === 'crop' && !isComparing && (
              <div className="absolute inset-0 z-20">
                <div
                  className="absolute left-0 right-0 top-0 bg-black/60 pointer-events-none"
                  style={{ height: `${editState.transform.crop.y * 100}%` }}
                />
                <div
                  className="absolute left-0 right-0 bottom-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${(editState.transform.crop.y + editState.transform.crop.height) * 100}%`,
                  }}
                />
                <div
                  className="absolute left-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${editState.transform.crop.y * 100}%`,
                    height: `${editState.transform.crop.height * 100}%`,
                    width: `${editState.transform.crop.x * 100}%`,
                  }}
                />
                <div
                  className="absolute right-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${editState.transform.crop.y * 100}%`,
                    height: `${editState.transform.crop.height * 100}%`,
                    left: `${(editState.transform.crop.x + editState.transform.crop.width) * 100}%`,
                  }}
                />

                <div
                  onPointerDown={(e) => handleCropPointerDown('move', e)}
                  style={{
                    left: `${editState.transform.crop.x * 100}%`,
                    top: `${editState.transform.crop.y * 100}%`,
                    width: `${editState.transform.crop.width * 100}%`,
                    height: `${editState.transform.crop.height * 100}%`,
                  }}
                  className="absolute border border-white/90 cursor-move"
                >
                  <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                    <div className="border-r border-b border-white/25" />
                    <div className="border-r border-b border-white/25" />
                    <div className="border-b border-white/25" />
                    <div className="border-r border-b border-white/25" />
                    <div className="border-r border-b border-white/25" />
                    <div className="border-b border-white/25" />
                    <div className="border-r border-white/25" />
                    <div className="border-r border-white/25" />
                    <div />
                  </div>

                  {(
                    [
                      { h: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                      { h: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                      { h: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                      { h: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                      { h: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                      { h: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                      { h: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize' },
                      { h: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize' },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.h}
                      onPointerDown={(e) => handleCropPointerDown(item.h, e)}
                      className={`absolute w-3.5 h-3.5 bg-white border border-zinc-900 rounded-xs shadow-sm ${item.cls}`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Text Layer Drag Handles */}
            {activeTool === 'text' && !isComparing && (
              <div className="absolute inset-0 z-20 pointer-events-none">
                {editState.textLayers.map((layer) => {
                  const isSel = layer.id === selectedTextId;
                  return (
                    <div
                      key={layer.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectText(layer.id);
                        textDragRef.current = {
                          id: layer.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: layer.x,
                          origY: layer.y,
                        };
                      }}
                      style={{
                        left: `${layer.x * 100}%`,
                        top: `${layer.y * 100}%`,
                      }}
                      className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded cursor-grab active:cursor-grabbing border transition-colors ${
                        isSel
                          ? 'border-[#E5A93B] bg-[#E5A93B]/10'
                          : 'border-white/30 hover:border-white/70 bg-black/20'
                      }`}
                    >
                      <span className="text-[10px] font-mono text-white/90 whitespace-nowrap">
                        {isSel ? 'Drag to position' : layer.text.slice(0, 14) || 'Text'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Drag & drop overlay */}
      {isDraggingFile && (
        <div className="absolute inset-4 z-40 rounded-xl border-2 border-dashed border-[#E5A93B] bg-[#111113]/90 flex flex-col items-center justify-center pointer-events-none">
          <Upload className="w-8 h-8 text-[#E5A93B] mb-2" />
          <p className="text-sm font-medium text-zinc-100">
            Drop photo or video to open in Kroma
          </p>
        </div>
      )}

      {/* Video Transport & Trim Timeline */}
      {mediaType === 'video' && sourceVideoUrl && (
        <div className="relative z-20 w-full px-5 py-2.5 border-t border-zinc-800/80 bg-[#151518] flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause video' : 'Play video'}
            className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <span className="text-xs font-mono-tabular text-zinc-300 whitespace-nowrap shrink-0">
            {formatTimecode(videoTime)} <span className="text-zinc-600">/</span>{' '}
            <span className="text-zinc-500">{formatTimecode(videoDuration)}</span>
          </span>

          {/* Timeline Scrubber + Trim Handles */}
          <div
            ref={timelineRef}
            onPointerDown={(e) => {
              timelineDragRef.current = 'seek';
              updateTimelineFromClientX(e.clientX, 'seek', false);
            }}
            className="relative flex-1 h-7 flex items-center cursor-pointer"
          >
            <div className="w-full h-2 rounded-full bg-zinc-800 relative overflow-hidden">
              {/* Active trimmed span */}
              <div
                className="absolute top-0 bottom-0 bg-[#E5A93B]/30"
                style={{
                  left: `${trimStartPct}%`,
                  width: `${Math.max(1, trimEndPct - trimStartPct)}%`,
                }}
              />
              {/* Playhead progress */}
              <div
                className="absolute top-0 bottom-0 bg-[#E5A93B]"
                style={{
                  left: `${trimStartPct}%`,
                  width: `${Math.max(0, Math.min(trimEndPct, playheadPct) - trimStartPct)}%`,
                }}
              />
            </div>

            {/* Trim Start Handle */}
            <div
              title="Drag to trim start"
              onPointerDown={(e) => {
                e.stopPropagation();
                timelineDragRef.current = 'trimStart';
              }}
              style={{ left: `${trimStartPct}%` }}
              className="absolute top-1 bottom-1 w-2 -translate-x-1/2 rounded-xs bg-zinc-200 hover:bg-[#E5A93B] border border-zinc-900 cursor-ew-resize z-10"
            />

            {/* Trim End Handle */}
            <div
              title="Drag to trim end"
              onPointerDown={(e) => {
                e.stopPropagation();
                timelineDragRef.current = 'trimEnd';
              }}
              style={{ left: `${trimEndPct}%` }}
              className="absolute top-1 bottom-1 w-2 -translate-x-1/2 rounded-xs bg-zinc-200 hover:bg-[#E5A93B] border border-zinc-900 cursor-ew-resize z-10"
            />

            {/* Playhead Thumb */}
            <div
              style={{ left: `${playheadPct}%` }}
              className="pointer-events-none absolute w-3 h-3 -translate-x-1/2 rounded-full bg-white border-2 border-zinc-950 shadow-sm z-20"
            />
          </div>

          <span className="text-xs font-mono-tabular text-zinc-400 whitespace-nowrap shrink-0">
            {editState.video.speed}×
          </span>

          <button
            type="button"
            onClick={() =>
              onUpdateVideoSettings({ muted: !editState.video.muted }, true)
            }
            aria-label={editState.video.muted ? 'Unmute audio' : 'Mute audio'}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            {editState.video.muted ? (
              <VolumeX className="w-4 h-4 text-zinc-500" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
        </div>
      )}

      {/* Bottom Studio Control Bar */}
      <div className="relative z-20 w-full h-11 px-5 border-t border-zinc-800/80 bg-[#141417] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-medium text-zinc-300 truncate max-w-[180px]">
            {fileName}
          </span>
          <span className="text-zinc-600" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-mono-tabular text-zinc-500 whitespace-nowrap">
            {naturalDims}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="w-px h-4 bg-zinc-800 mx-1.5" />

          <button
            type="button"
            onClick={() => zoomStep(-0.15)}
            aria-label="Zoom out"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom('fit')}
            className="px-2 py-1 rounded-md text-xs font-mono-tabular text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer min-w-[54px] text-center"
            title="Fit to screen"
          >
            {Math.round(displayBox.effectiveZoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => zoomStep(0.15)}
            aria-label="Zoom in"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(zoom === 'fit' ? 1 : 'fit')}
            title={zoom === 'fit' ? 'View 100%' : 'Fit to screen'}
            aria-label="Toggle fit zoom"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
