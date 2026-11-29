import React, { useMemo, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import {
  createRenderWorkspace,
  getTransformedBaseSize,
  renderEditedCanvas,
} from '../engine/imagePipeline';
import { EditState, MediaType } from '../types/editor';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  mediaType: MediaType;
  sourceImage: HTMLImageElement | null;
  sourceVideoUrl: string;
  videoDuration: number;
  videoDims: { width: number; height: number };
  fileName: string;
  editState: EditState;
}

type PhotoFormat = 'image/jpeg' | 'image/png' | 'image/webp';
type VideoBitrateTier = 'high' | 'balanced' | 'compact';

const BITRATE_BPS: Record<VideoBitrateTier, number> = {
  high: 12_000_000,
  balanced: 6_000_000,
  compact: 3_000_000,
};

function getSupportedVideoMimeTypes(): { mime: string; label: string; ext: string }[] {
  if (typeof MediaRecorder === 'undefined') return [];
  const candidates = [
    { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', label: 'MP4 (H.264)', ext: 'mp4' },
    { mime: 'video/mp4', label: 'MP4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', label: 'WebM (VP9)', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', label: 'WebM (VP8)', ext: 'webm' },
    { mime: 'video/webm', label: 'WebM', ext: 'webm' },
  ];
  const seenLabels = new Set<string>();
  const out: { mime: string; label: string; ext: string }[] = [];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime) && !seenLabels.has(c.ext + c.label.slice(0, 4))) {
      seenLabels.add(c.ext + c.label.slice(0, 4));
      out.push(c);
    }
  }
  return out;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  mediaType,
  sourceImage,
  sourceVideoUrl,
  videoDuration,
  videoDims,
  fileName,
  editState,
}) => {
  // Photo export state
  const [photoFormat, setPhotoFormat] = useState<PhotoFormat>('image/jpeg');
  const [quality, setQuality] = useState<number>(92);
  const [scale, setScale] = useState<number>(1);

  // Video export state
  const supportedVideoTypes = useMemo(() => getSupportedVideoMimeTypes(), []);
  const [selectedVideoMime, setSelectedVideoMime] = useState<string>(
    supportedVideoTypes[0]?.mime || 'video/webm'
  );
  const [videoScale, setVideoScale] = useState<number>(1);
  const [exportFps, setExportFps] = useState<30 | 60>(editState.video.targetFps);
  const [bitrateTier, setBitrateTier] = useState<VideoBitrateTier>('high');

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const cancelExportRef = useRef(false);

  const srcWidth = mediaType === 'image' ? sourceImage?.naturalWidth || 0 : videoDims.width;
  const srcHeight = mediaType === 'image' ? sourceImage?.naturalHeight || 0 : videoDims.height;

  const outputDims = useMemo(() => {
    if (!srcWidth || !srcHeight) return { width: 0, height: 0 };
    const base = getTransformedBaseSize(srcWidth, srcHeight, editState.transform.rotation90);
    const cropW = Math.round(editState.transform.crop.width * base.width);
    const cropH = Math.round(editState.transform.crop.height * base.height);

    const hasFrame = editState.frame.style !== 'none' && editState.frame.thickness > 0;
    const shorter = Math.min(cropW, cropH);
    const pad = hasFrame ? Math.round(shorter * (editState.frame.thickness / 100) * 0.22) : 0;

    const activeScale = mediaType === 'image' ? scale : videoScale;
    // Video encoders prefer even pixel dimensions
    let outW = Math.max(16, Math.round((cropW + pad * 2) * activeScale));
    let outH = Math.max(16, Math.round((cropH + pad * 2) * activeScale));
    if (mediaType === 'video') {
      outW = outW % 2 === 0 ? outW : outW + 1;
      outH = outH % 2 === 0 ? outH : outH + 1;
    }

    return { width: outW, height: outH };
  }, [srcWidth, srcHeight, editState, scale, videoScale, mediaType]);

  if (!isOpen) return null;
  if (mediaType === 'image' && !sourceImage) return null;
  if (mediaType === 'video' && !sourceVideoUrl) return null;

  const handlePhotoDownload = () => {
    if (!sourceImage) return;
    setIsExporting(true);
    requestAnimationFrame(() => {
      try {
        const fullCanvas = document.createElement('canvas');
        renderEditedCanvas(sourceImage, fullCanvas, editState, {
          applyCrop: true,
          includeFrame: true,
        });

        let exportCanvas = fullCanvas;
        if (scale !== 1) {
          const scaled = document.createElement('canvas');
          scaled.width = Math.max(16, Math.round(fullCanvas.width * scale));
          scaled.height = Math.max(16, Math.round(fullCanvas.height * scale));
          const sCtx = scaled.getContext('2d');
          if (sCtx) {
            sCtx.imageSmoothingEnabled = true;
            sCtx.imageSmoothingQuality = 'high';
            sCtx.drawImage(fullCanvas, 0, 0, scaled.width, scaled.height);
            exportCanvas = scaled;
          }
        }

        const ext =
          photoFormat === 'image/png' ? 'png' : photoFormat === 'image/webp' ? 'webp' : 'jpg';
        const baseName = fileName.replace(/\.[^.]+$/, '') || 'kroma-edit';
        const dataUrl = exportCanvas.toDataURL(
          photoFormat,
          photoFormat === 'image/png' ? undefined : quality / 100
        );

        const link = document.createElement('a');
        link.download = `${baseName}-kroma.${ext}`;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        onClose();
      } finally {
        setIsExporting(false);
      }
    });
  };

  const handleVideoDownload = async () => {
    setExportError(null);
    setIsExporting(true);
    setExportProgress(0);
    cancelExportRef.current = false;

    const hiddenVideo = document.createElement('video');
    hiddenVideo.crossOrigin = 'anonymous';
    hiddenVideo.src = sourceVideoUrl;
    hiddenVideo.playsInline = true;
    hiddenVideo.preload = 'auto';
    hiddenVideo.muted = editState.video.muted || editState.video.speed !== 1;

    try {
      await new Promise<void>((resolve, reject) => {
        hiddenVideo.onloadeddata = () => resolve();
        hiddenVideo.onerror = () => reject(new Error('Could not load video for export.'));
      });

      const trimStart = Math.max(0, editState.video.trimStart);
      const rawEnd =
        editState.video.trimEnd > trimStart ? editState.video.trimEnd : videoDuration || hiddenVideo.duration;
      const trimEnd = Math.min(hiddenVideo.duration || rawEnd, rawEnd);
      const clipDuration = Math.max(0.2, trimEnd - trimStart);

      hiddenVideo.currentTime = trimStart;
      await new Promise<void>((resolve) => {
        hiddenVideo.onseeked = () => resolve();
      });
      hiddenVideo.playbackRate = editState.video.speed;

      // Downscaled or target export canvas
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = outputDims.width;
      exportCanvas.height = outputDims.height;

      // Also use an intermediate downscale canvas if videoScale < 1
      const renderCanvas = document.createElement('canvas');
      const workspace = createRenderWorkspace();

      const canvasStream = exportCanvas.captureStream(exportFps);

      // Attach audio track if available and unmuted at 1x speed
      let audioCtx: AudioContext | null = null;
      if (!hiddenVideo.muted && editState.video.speed === 1) {
        try {
          audioCtx = new AudioContext();
          const sourceNode = audioCtx.createMediaElementSource(hiddenVideo);
          const dest = audioCtx.createMediaStreamDestination();
          sourceNode.connect(dest);
          const audioTracks = dest.stream.getAudioTracks();
          audioTracks.forEach((t) => canvasStream.addTrack(t));
        } catch {
          // Video may have no audio track; continue cleanly with video only
        }
      }

      const activeMimeObj =
        supportedVideoTypes.find((t) => t.mime === selectedVideoMime) ||
        supportedVideoTypes[0] || {
          mime: 'video/webm',
          label: 'WebM',
          ext: 'webm',
        };

      const recorder = new MediaRecorder(canvasStream, {
        mimeType: activeMimeObj.mime,
        videoBitsPerSecond: BITRATE_BPS[bitrateTier],
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start(120);
      await hiddenVideo.play();

      const expCtx = exportCanvas.getContext('2d');

      await new Promise<void>((resolve) => {
        const step = () => {
          if (cancelExportRef.current) {
            resolve();
            return;
          }

          renderEditedCanvas(hiddenVideo, renderCanvas, editState, {
            applyCrop: true,
            includeFrame: true,
            isVideoFrame: true,
            stabilizeTimeSec: hiddenVideo.currentTime,
            workspace,
          });

          if (expCtx) {
            expCtx.imageSmoothingEnabled = true;
            expCtx.imageSmoothingQuality = 'high';
            expCtx.drawImage(renderCanvas, 0, 0, exportCanvas.width, exportCanvas.height);
          }

          const pct = Math.min(
            100,
            Math.max(0, ((hiddenVideo.currentTime - trimStart) / clipDuration) * 100)
          );
          setExportProgress(Math.round(pct));

          if (hiddenVideo.currentTime >= trimEnd - 0.04 || hiddenVideo.ended) {
            resolve();
            return;
          }

          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });

      hiddenVideo.pause();
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      await donePromise;
      if (audioCtx) {
        await audioCtx.close().catch(() => {});
      }

      if (!cancelExportRef.current && chunks.length > 0) {
        const blob = new Blob(chunks, { type: activeMimeObj.mime });
        const url = URL.createObjectURL(blob);
        const baseName = fileName.replace(/\.[^.]+$/, '') || 'kroma-video';
        const link = document.createElement('a');
        link.download = `${baseName}-kroma-smooth.${activeMimeObj.ext}`;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        onClose();
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      hiddenVideo.src = '';
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  const handleClose = () => {
    if (isExporting && mediaType === 'video') {
      cancelExportRef.current = true;
    } else {
      onClose();
    }
  };

  const trimmedLength =
    mediaType === 'video'
      ? Math.max(
          0.2,
          ((editState.video.trimEnd > editState.video.trimStart
            ? editState.video.trimEnd
            : videoDuration) -
            editState.video.trimStart) /
            editState.video.speed
        )
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md bg-[#18181B] border border-zinc-800 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <h2 id="export-modal-title" className="text-base font-semibold text-zinc-100">
            {mediaType === 'video' ? 'Export Smooth Video' : 'Export Photograph'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close export dialog"
            className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {mediaType === 'image' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-2">File Format</label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                  {(
                    [
                      { id: 'image/jpeg', label: 'JPEG' },
                      { id: 'image/png', label: 'PNG' },
                      { id: 'image/webp', label: 'WebP' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPhotoFormat(item.id)}
                      className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        photoFormat === item.id
                          ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {photoFormat !== 'image/png' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="export-quality" className="text-xs font-medium text-zinc-400">
                      Compression Quality
                    </label>
                    <span className="text-xs font-mono-tabular text-zinc-200">{quality}%</span>
                  </div>
                  <input
                    id="export-quality"
                    type="range"
                    min={20}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="kroma-slider"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-2">
                  Resolution Scale
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                  {[
                    { value: 1, label: '100% Full' },
                    { value: 0.75, label: '75%' },
                    { value: 0.5, label: '50%' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setScale(opt.value)}
                      className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        scale === opt.value
                          ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-2">
                  Video Container
                </label>
                <div
                  className="grid gap-1.5 p-1 bg-[#111113] rounded-lg border border-zinc-800"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, supportedVideoTypes.length)}, minmax(0, 1fr))`,
                  }}
                >
                  {supportedVideoTypes.map((vt) => (
                    <button
                      key={vt.mime}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setSelectedVideoMime(vt.mime)}
                      className={`py-2 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer truncate ${
                        selectedVideoMime === vt.mime
                          ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {vt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-2">
                  Smoothness Frame Rate
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                  {([30, 60] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setExportFps(fps)}
                      className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        exportFps === fps
                          ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {fps === 60 ? '60 FPS Smooth' : '30 FPS Standard'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-2">
                    Clarity &amp; Bitrate
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                    {(
                      [
                        { id: 'high', label: 'High' },
                        { id: 'balanced', label: 'Mid' },
                        { id: 'compact', label: 'Low' },
                      ] as const
                    ).map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setBitrateTier(tier.id)}
                        className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          bitrateTier === tier.id
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-2">
                    Resolution Scale
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#111113] rounded-lg border border-zinc-800">
                    {[
                      { value: 1, label: '100%' },
                      { value: 0.75, label: '75%' },
                      { value: 0.5, label: '50%' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setVideoScale(opt.value)}
                        className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          videoScale === opt.value
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {isExporting && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">Rendering smoothed video…</span>
                    <span className="font-mono-tabular text-[#E5A93B]">{exportProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#E5A93B] transition-all duration-150"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {exportError && (
                <p className="text-xs text-red-400">{exportError}</p>
              )}
            </>
          )}

          {/* Output summary */}
          <div className="flex items-center justify-between py-3 px-3.5 rounded-lg bg-[#111113] border border-zinc-800/80 text-xs">
            <span className="text-zinc-400">
              {mediaType === 'video' ? 'Output Video' : 'Output Dimensions'}
            </span>
            <span className="font-mono-tabular text-zinc-200">
              {outputDims.width} × {outputDims.height} px
              {mediaType === 'video' ? ` · ${trimmedLength.toFixed(1)}s · ${exportFps} fps` : ''}
            </span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-zinc-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
          >
            {isExporting ? 'Cancel Export' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={mediaType === 'video' ? handleVideoDownload : handlePhotoDownload}
            disabled={isExporting}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-950 bg-[#E5A93B] hover:bg-[#EEB64D] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isExporting
              ? mediaType === 'video'
                ? 'Rendering…'
                : 'Exporting…'
              : mediaType === 'video'
              ? 'Export Video'
              : 'Download Image'}
          </button>
        </div>
      </div>
    </div>
  );
};
