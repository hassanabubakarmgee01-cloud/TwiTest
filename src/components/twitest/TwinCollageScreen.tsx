import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Download,
  Heart,
  ImagePlus,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';

type CollageTemplate = 'twin-split' | 'polaroid-duo' | 'heart-match' | 'magazine';
type CollageThemeId = 'blush' | 'violet' | 'midnight' | 'cream';

interface TwinCollageScreenProps {
  onBack: () => void;
  defaultScoreText?: string;
}

const TEMPLATES: { id: CollageTemplate; label: string }[] = [
  { id: 'twin-split', label: 'Twin Split' },
  { id: 'polaroid-duo', label: 'Polaroid Duo' },
  { id: 'heart-match', label: 'Heart Match' },
  { id: 'magazine', label: 'Cover' },
];

const THEMES: {
  id: CollageThemeId;
  label: string;
  bgTop: string;
  bgBot: string;
  cardBg: string;
  textMain: string;
  accent: string;
  badgeText: string;
}[] = [
  {
    id: 'blush',
    label: 'Blush',
    bgTop: '#FCE7F3',
    bgBot: '#FBCFE8',
    cardBg: '#FFFFFF',
    textMain: '#500724',
    accent: '#DB2777',
    badgeText: '#FFFFFF',
  },
  {
    id: 'violet',
    label: 'Violet',
    bgTop: '#EDE9FE',
    bgBot: '#DDD6FE',
    cardBg: '#FFFFFF',
    textMain: '#2E1065',
    accent: '#7C3AED',
    badgeText: '#FFFFFF',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    bgTop: '#0F172A',
    bgBot: '#1E1B4B',
    cardBg: '#1E293B',
    textMain: '#F8FAFC',
    accent: '#F472B6',
    badgeText: '#0F172A',
  },
  {
    id: 'cream',
    label: 'Cream',
    bgTop: '#FEF3C7',
    bgBot: '#FDE68A',
    cardBg: '#FFFDF7',
    textMain: '#451A03',
    accent: '#9333EA',
    badgeText: '#FFFFFF',
  },
];

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  placeholderLabel: string,
  themeAccent: string,
  isDarkTheme: boolean
) {
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    ctx.save();
    ctx.fillStyle = isDarkTheme ? '#334155' : '#F3E8FF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = themeAccent;
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(placeholderLabel, x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;

  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 2;
  }

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

export const TwinCollageScreen: React.FC<TwinCollageScreenProps> = ({
  onBack,
  defaultScoreText = '98% Twin Match',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputARef = useRef<HTMLInputElement>(null);
  const inputBRef = useRef<HTMLInputElement>(null);

  const [photoAUrl, setPhotoAUrl] = useState<string | null>(null);
  const [photoBUrl, setPhotoBUrl] = useState<string | null>(null);
  const [imgA, setImgA] = useState<HTMLImageElement | null>(null);
  const [imgB, setImgB] = useState<HTMLImageElement | null>(null);

  const [template, setTemplate] = useState<CollageTemplate>('twin-split');
  const [themeId, setThemeId] = useState<CollageThemeId>('blush');
  const [showScoreBadge, setShowScoreBadge] = useState(true);
  const [scoreText, setScoreText] = useState(defaultScoreText);
  const [caption, setCaption] = useState('Double Trouble');

  const [exportOpen, setExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportCompleted, setExportCompleted] = useState(false);
  const exportedFileRef = useRef<File | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!photoAUrl) {
      setImgA(null);
      return;
    }
    const image = new Image();
    image.onload = () => setImgA(image);
    image.src = photoAUrl;
  }, [photoAUrl]);

  useEffect(() => {
    if (!photoBUrl) {
      setImgB(null);
      return;
    }
    const image = new Image();
    image.onload = () => setImgB(image);
    image.src = photoBUrl;
  }, [photoBUrl]);

  const handlePickPhoto = (slot: 'A' | 'B', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) {
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        if (slot === 'A') setPhotoAUrl(ev.target.result);
        else setPhotoBUrl(ev.target.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const renderCollageCanvas = useCallback(
    (target: HTMLCanvasElement) => {
      const W = 1080;
      const H = 1350;
      if (target.width !== W || target.height !== H) {
        target.width = W;
        target.height = H;
      }
      const ctx = target.getContext('2d');
      if (!ctx) return;

      const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
      const isDark = theme.id === 'midnight';

      // Background gradient
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, theme.bgTop);
      grad.addColorStop(1, theme.bgBot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle decorative soft rings
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(130, 140, 200, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W - 110, H - 150, 230, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (template === 'twin-split') {
        // Outer white/card frame
        ctx.save();
        ctx.fillStyle = theme.cardBg;
        ctx.beginPath();
        ctx.roundRect(56, 72, W - 112, H - 144, 48);
        ctx.fill();
        ctx.restore();

        // Top Title
        ctx.fillStyle = theme.accent;
        ctx.font = '800 34px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TWITEST · TWIN EDITION', W / 2, 148);

        // Two side-by-side vertical panels
        const gap = 26;
        const padX = 96;
        const panelW = (W - padX * 2 - gap) / 2;
        const panelY = 200;
        const panelH = 850;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(padX, panelY, panelW, panelH, 32);
        ctx.clip();
        drawCoverImage(ctx, imgA, padX, panelY, panelW, panelH, 'Tap + Twin A', theme.accent, isDark);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(padX + panelW + gap, panelY, panelW, panelH, 32);
        ctx.clip();
        drawCoverImage(
          ctx,
          imgB,
          padX + panelW + gap,
          panelY,
          panelW,
          panelH,
          'Tap + Twin B',
          theme.accent,
          isDark
        );
        ctx.restore();

        // Caption at bottom
        if (caption.trim()) {
          ctx.fillStyle = theme.textMain;
          ctx.font = '800 54px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(caption.trim().slice(0, 32), W / 2, 1148);
        }

        ctx.fillStyle = isDark ? 'rgba(248,250,252,0.6)' : 'rgba(71,85,105,0.75)';
        ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Made in TwiTest Studio', W / 2, 1212);
      } else if (template === 'polaroid-duo') {
        const drawPolaroid = (
          img: HTMLImageElement | null,
          cx: number,
          cy: number,
          angleDeg: number,
          placeholder: string,
          subLabel: string
        ) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((angleDeg * Math.PI) / 180);

          // Drop shadow
          ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
          ctx.beginPath();
          ctx.roundRect(-248, -288, 496, 610, 26);
          ctx.fill();

          // Polaroid card
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.roundRect(-254, -296, 508, 614, 24);
          ctx.fill();

          // Photo window
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(-222, -264, 444, 464, 14);
          ctx.clip();
          drawCoverImage(ctx, img, -222, -264, 444, 464, placeholder, theme.accent, false);
          ctx.restore();

          ctx.fillStyle = '#334155';
          ctx.font = '700 32px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(subLabel, 0, 262);
          ctx.restore();
        };

        drawPolaroid(imgA, 345, 515, -5.5, 'Twin A', 'Twin A');
        drawPolaroid(imgB, 735, 650, 5.5, 'Twin B', 'Twin B');

        if (caption.trim()) {
          ctx.fillStyle = theme.textMain;
          ctx.font = '800 58px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(caption.trim().slice(0, 32), W / 2, 1140);
        }
      } else if (template === 'heart-match') {
        // Large framed circles side by side / slightly overlapping
        ctx.save();
        ctx.fillStyle = theme.cardBg;
        ctx.beginPath();
        ctx.roundRect(54, 110, W - 108, H - 220, 52);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = theme.accent;
        ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('COMPATIBILITY COLLAGE', W / 2, 198);

        const r = 248;
        const cy = 585;
        const c1x = 325;
        const c2x = 755;

        const drawCirclePortrait = (img: HTMLImageElement | null, cx: number, label: string) => {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
          ctx.fillStyle = theme.accent;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.clip();
          drawCoverImage(ctx, img, cx - r, cy - r, r * 2, r * 2, label, theme.accent, isDark);
          ctx.restore();
        };

        drawCirclePortrait(imgA, c1x, 'Twin A');
        drawCirclePortrait(imgB, c2x, 'Twin B');

        // Center heart medallion
        ctx.save();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(W / 2, cy, 62, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.fillStyle = theme.accent;
        ctx.font = '800 52px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♥', W / 2, cy + 4);
        ctx.restore();

        if (caption.trim()) {
          ctx.fillStyle = theme.textMain;
          ctx.font = '800 56px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(caption.trim().slice(0, 32), W / 2, 1015);
        }
      } else {
        // Magazine Cover template
        ctx.fillStyle = theme.cardBg;
        ctx.beginPath();
        ctx.roundRect(48, 48, W - 96, H - 96, 36);
        ctx.fill();

        ctx.fillStyle = theme.accent;
        ctx.font = '900 92px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TWITEST', W / 2, 168);

        ctx.fillStyle = theme.textMain;
        ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('SPECIAL TWIN ISSUE', W / 2, 212);

        const pY = 250;
        const pH = 770;
        const pW = 456;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(82, pY, pW, pH, 24);
        ctx.clip();
        drawCoverImage(ctx, imgA, 82, pY, pW, pH, 'Twin A', theme.accent, isDark);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(542, pY, pW, pH, 24);
        ctx.clip();
        drawCoverImage(ctx, imgB, 542, pY, pW, pH, 'Twin B', theme.accent, isDark);
        ctx.restore();

        if (caption.trim()) {
          ctx.fillStyle = theme.textMain;
          ctx.font = '800 52px "Outfit", sans-serif';
          ctx.fillText(caption.trim().slice(0, 32), W / 2, 1145);
        }
      }

      // Compatibility Score Badge overlay
      if (showScoreBadge && scoreText.trim()) {
        const badgeText = scoreText.trim().slice(0, 26);
        ctx.save();
        ctx.font = '800 32px "Outfit", sans-serif';
        const metrics = ctx.measureText(badgeText);
        const bw = Math.min(W - 140, Math.max(300, metrics.width + 92));
        const bh = 74;
        const bx = (W - bw) / 2;
        const by = template === 'heart-match' ? 848 : 955;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.beginPath();
        ctx.roundRect(bx, by + 8, bw, bh, 999);
        ctx.fill();

        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 999);
        ctx.fill();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.fillStyle = theme.badgeText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, W / 2, by + bh / 2 + 1);
        ctx.restore();
      }
    },
    [template, themeId, imgA, imgB, showScoreBadge, scoreText, caption]
  );

  useEffect(() => {
    if (canvasRef.current) {
      renderCollageCanvas(canvasRef.current);
    }
  }, [renderCollageCanvas]);

  const waitTick = (ms = 90) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

  const exportCollage = async () => {
    setShareNote(null);
    setExportCompleted(false);
    exportedFileRef.current = null;
    setIsExporting(true);
    setExportProgress(12);

    try {
      await waitTick(100);
      const outCanvas = document.createElement('canvas');
      renderCollageCanvas(outCanvas);
      setExportProgress(58);
      await waitTick(100);

      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, 'image/png')
      );
      if (!blob) throw new Error('Could not encode collage.');

      setExportProgress(90);
      await waitTick(90);

      const outName = `twitest-twin-collage-${Date.now()}.png`;
      exportedFileRef.current = new File([blob], outName, { type: 'image/png' });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = outName;
      link.href = url;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      setExportProgress(100);
      setExportCompleted(true);
      setShareNote('Twin collage exported 100% — choose an app to share!');
    } catch {
      setExportProgress(0);
      setShareNote('Could not export collage. Please try again.');
    } finally {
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
            title: 'TwiTest Twin Collage',
            text: `Check out our Twin Collage on ${app}!`,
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
    <div className="w-full max-w-md sm:max-w-lg mx-auto px-2 sm:px-4 pt-3 pb-8 space-y-3">
      <input
        ref={inputARef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handlePickPhoto('A', e)}
      />
      <input
        ref={inputBRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handlePickPhoto('B', e)}
      />

      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Start Editing"
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <div className="text-base font-extrabold text-white truncate">Twin Collage</div>
          <div className="text-[11px] text-white/80 truncate">Side-by-side twin frames</div>
        </div>

        <button
          type="button"
          onClick={() => {
            setShareNote(null);
            setExportProgress(0);
            setExportCompleted(false);
            exportedFileRef.current = null;
            setExportOpen(true);
          }}
          className="min-h-[44px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-4 h-4" />
          Export
        </button>
      </div>

      {/* Live Collage Preview */}
      <div className="rounded-3xl bg-white/95 p-2 shadow-xl space-y-2.5">
        <div className="relative w-full h-[54dvh] min-h-[340px] max-h-[66dvh] rounded-2xl bg-slate-950 overflow-hidden flex items-center justify-center">
          <canvas ref={canvasRef} className="w-full h-full object-contain block" />
        </div>

        {/* Pick Twin A / Swap / Pick Twin B */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-1 pb-0.5">
          <button
            type="button"
            onClick={() => inputARef.current?.click()}
            className="min-h-[44px] px-3 py-2 rounded-2xl bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ImagePlus className="w-4 h-4 text-pink-500 shrink-0" />
            <span className="truncate">{photoAUrl ? 'Change Twin A' : 'Add Twin A'}</span>
          </button>

          <button
            type="button"
            aria-label="Swap Twin A and Twin B photos"
            onClick={() => {
              setPhotoAUrl(photoBUrl);
              setPhotoBUrl(photoAUrl);
            }}
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-purple-100 hover:bg-purple-200 text-purple-900 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => inputBRef.current?.click()}
            className="min-h-[44px] px-3 py-2 rounded-2xl bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ImagePlus className="w-4 h-4 text-purple-600 shrink-0" />
            <span className="truncate">{photoBUrl ? 'Change Twin B' : 'Add Twin B'}</span>
          </button>
        </div>
      </div>

      {/* Frame Templates & Badge Controls */}
      <div className="rounded-3xl bg-white/95 text-slate-900 p-4 sm:p-5 shadow-xl space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
            <Sparkles className="w-3.5 h-3.5 text-purple-600" />
            Frame Template
          </div>
          <div className="grid grid-cols-4 gap-2">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setTemplate(tpl.id)}
                className={`min-h-[42px] px-2 py-2 rounded-2xl text-[11px] font-bold border transition-colors cursor-pointer ${
                  template === tpl.id
                    ? 'bg-gradient-to-r from-pink-500 to-purple-600 border-transparent text-white shadow-sm'
                    : 'bg-purple-50 border-purple-100 text-purple-900 hover:bg-purple-100'
                }`}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-800">Frame Color</div>
          <div className="grid grid-cols-4 gap-2">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setThemeId(t.id)}
                className={`min-h-[40px] px-2 rounded-2xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  themeId === t.id
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-purple-50 border-purple-100 text-purple-900 hover:bg-purple-100'
                }`}
              >
                <span
                  className="w-3 h-3 rounded-full border border-white/70 shrink-0"
                  style={{ backgroundColor: t.accent }}
                />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-pink-500" />
                Score Badge
              </span>
              <button
                type="button"
                onClick={() => setShowScoreBadge((v) => !v)}
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                  showScoreBadge ? 'bg-purple-600 text-white' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {showScoreBadge ? 'Shown' : 'Hidden'}
              </button>
            </div>
            <input
              type="text"
              value={scoreText}
              maxLength={26}
              disabled={!showScoreBadge}
              onChange={(e) => setScoreText(e.target.value)}
              placeholder="98% Twin Match"
              className="w-full h-10 px-3 rounded-xl border border-purple-200 bg-purple-50/50 text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-purple-400 disabled:opacity-50"
            />
          </div>

          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-700">Collage Caption</div>
            <input
              type="text"
              value={caption}
              maxLength={32}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Double Trouble"
              className="w-full h-10 px-3 rounded-xl border border-purple-200 bg-purple-50/50 text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-purple-400"
            />
          </div>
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
                {exportCompleted ? 'Exported & Ready to Share' : 'Export Twin Collage'}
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
                      stroke="url(#collageExportGrad)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 40}
                      strokeDashoffset={2 * Math.PI * 40 * (1 - exportProgress / 100)}
                      className="transition-all duration-200"
                    />
                    <defs>
                      <linearGradient id="collageExportGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ec4899" />
                        <stop offset="100%" stopColor="#9333ea" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-extrabold font-mono-tabular text-slate-900">
                      {exportProgress}%
                    </span>
                    {exportCompleted && <Check className="w-4 h-4 text-emerald-600 -mt-0.5" />}
                  </div>
                </div>
                <p className="text-xs font-bold text-slate-600">
                  {exportCompleted
                    ? 'Collage fully exported (100%)'
                    : 'Exporting twin collage…'}
                </p>
              </div>
            )}

            {!exportCompleted ? (
              <button
                type="button"
                disabled={isExporting}
                onClick={exportCollage}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-pink-500 to-purple-600 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {isExporting ? `Exporting (${exportProgress}%)…` : 'Download Twin Collage'}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-bold text-slate-500 text-center">Share to App</div>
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
