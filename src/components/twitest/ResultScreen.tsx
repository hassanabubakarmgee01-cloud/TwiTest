import React, { useState } from 'react';
import { Download, LayoutGrid, RotateCcw, Share2, Trophy, X } from 'lucide-react';
import { CHARACTER_ASSETS } from '../../data/twitestData';
import { QuizOutcome } from './QuizScreen';

interface ResultScreenProps {
  outcome: QuizOutcome;
  onPlayAgain: () => void;
  onGoHome: () => void;
  onOpenCollage?: () => void;
}

const CONFETTI_PIECES = [
  { left: '8%', color: '#FDE047', delay: '0s' },
  { left: '18%', color: '#F472B6', delay: '0.3s' },
  { left: '29%', color: '#60A5FA', delay: '0.6s' },
  { left: '42%', color: '#A855F7', delay: '0.15s' },
  { left: '55%', color: '#34D399', delay: '0.45s' },
  { left: '68%', color: '#FBBF24', delay: '0.75s' },
  { left: '80%', color: '#F472B6', delay: '0.25s' },
  { left: '91%', color: '#60A5FA', delay: '0.55s' },
];

export const ResultScreen: React.FC<ResultScreenProps> = ({
  outcome,
  onPlayAgain,
  onGoHome,
  onOpenCollage,
}) => {
  const [shareOpen, setShareOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const winnerLabel = outcome.winner === 'A' ? 'Option A Wins!' : 'Option B Wins!';
  const sceneUrl =
    outcome.winner === 'A'
      ? CHARACTER_ASSETS.boyWinScene
      : CHARACTER_ASSETS.girlWinScene;
  const sceneAlt =
    outcome.winner === 'A'
      ? 'Option A boy celebrating and Option B girl clapping'
      : 'Option B girl celebrating and Option A boy clapping';

  const generateResultCardPng = async (): Promise<string> => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#F472B6');
    grad.addColorStop(0.55, '#C084FC');
    grad.addColorStop(1, '#7C3AED');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // White rounded card
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(70, 90, 940, 1170, 48);
    ctx.fill();

    // Header
    ctx.fillStyle = '#7E22CE';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`TwiTest · ${outcome.testTitle}`, 540, 175);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 64px "Outfit", sans-serif';
    ctx.fillText(winnerLabel, 540, 260);

    ctx.fillStyle = '#475569';
    ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(outcome.featuredQuestion, 540, 325);

    // Draw cartoon scene
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = sceneUrl;
    });
    if (img.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(120, 385, 840, 620, 32);
      ctx.clip();
      ctx.drawImage(img, 120, 385, 840, 620);
      ctx.restore();
    }

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 42px "JetBrains Mono", monospace';
    ctx.fillText(
      `Option A: ${outcome.scoreA}   ·   Option B: ${outcome.scoreB}`,
      540,
      1115
    );

    ctx.fillStyle = '#64748B';
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Played on TwiTest', 540, 1190);

    return canvas.toDataURL('image/png');
  };

  const handleDownloadCard = async () => {
    const dataUrl = await generateResultCardPng();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.download = `twitest-${outcome.winner.toLowerCase()}-wins.png`;
    a.href = dataUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setShareFeedback('Result image downloaded. Ready to post!');
  };

  const handleShareTarget = async (platform: 'WhatsApp' | 'Instagram' | 'TikTok' | 'CapCut') => {
    const shareText = `${winnerLabel} ${outcome.featuredQuestion} (Score: Option A ${outcome.scoreA} - Option B ${outcome.scoreB}) on TwiTest!`;

    if (platform === 'WhatsApp') {
      if (navigator.share) {
        try {
          await navigator.share({ title: 'TwiTest Result', text: shareText });
          return;
        } catch {
          // Fallback to download + feedback
        }
      }
      await handleDownloadCard();
      setShareFeedback('Result card saved — attach it directly in WhatsApp!');
      return;
    }

    await handleDownloadCard();
    setShareFeedback(`Result card saved — open ${platform} to upload & share!`);
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-6 pb-28 space-y-5">
      <div className="relative overflow-hidden rounded-3xl bg-white/95 text-slate-900 p-6 sm:p-8 shadow-2xl shadow-purple-950/20 text-center space-y-5">
        {/* Confetti Layer */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-52 overflow-hidden">
          {CONFETTI_PIECES.map((c, idx) => (
            <span
              key={idx}
              className="confetti-piece absolute top-0 w-2.5 h-4 rounded-xs"
              style={{
                left: c.left,
                backgroundColor: c.color,
                animationDelay: c.delay,
              }}
            />
          ))}
        </div>

        {/* Trophy & Title */}
        <div className="relative z-10 flex flex-col items-center gap-2">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-amber-300 to-amber-500 text-amber-950 flex items-center justify-center shadow-lg shadow-amber-500/30">
            <Trophy className="w-8 h-8" />
          </div>
          <div className="text-xs font-semibold text-purple-600 mt-1">
            Result · {outcome.testTitle}
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 text-balance">
            {winnerLabel} {outcome.featuredQuestion}
          </h1>
          <p className="text-sm font-mono-tabular text-slate-600">
            Option A: {outcome.scoreA} · Option B: {outcome.scoreB}
          </p>
        </div>

        {/* Celebration Cartoon Scene */}
        <div className="relative z-10 rounded-2xl overflow-hidden border border-purple-100 bg-purple-50 aspect-[4/3]">
          <img
            src={sceneUrl}
            alt={sceneAlt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        {/* Actions */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onPlayAgain}
            className="min-h-[50px] px-5 py-3 rounded-2xl bg-purple-100 hover:bg-purple-200 text-purple-900 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            type="button"
            onClick={() => {
              setShareFeedback(null);
              setShareOpen(true);
            }}
            className="min-h-[50px] px-5 py-3 rounded-2xl bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-purple-500/25 transition-all cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Share Result
          </button>
        </div>

        {onOpenCollage && (
          <button
            type="button"
            onClick={onOpenCollage}
            className="relative z-10 w-full min-h-[48px] px-5 py-3 rounded-2xl bg-pink-50 hover:bg-pink-100 border border-pink-200 text-pink-900 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
            Make Twin Collage With Your Photos
          </button>
        )}

        <button
          type="button"
          onClick={onGoHome}
          className="relative z-10 text-xs font-semibold text-slate-500 hover:text-purple-700 transition-colors cursor-pointer"
        >
          Back to Home Screen
        </button>
      </div>

      {/* Share Sheet Modal */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">Share Result</h2>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Close share sheet"
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { name: 'WhatsApp', bg: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900' },
                  { name: 'Instagram', bg: 'bg-pink-50 hover:bg-pink-100 text-pink-900' },
                  { name: 'TikTok', bg: 'bg-slate-100 hover:bg-slate-200 text-slate-900' },
                  { name: 'CapCut', bg: 'bg-purple-50 hover:bg-purple-100 text-purple-900' },
                ] as const
              ).map((app) => (
                <button
                  key={app.name}
                  type="button"
                  onClick={() => handleShareTarget(app.name)}
                  className={`min-h-[48px] px-4 py-3 rounded-2xl font-bold text-sm transition-colors cursor-pointer ${app.bg}`}
                >
                  {app.name}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDownloadCard}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Save Result Image
            </button>

            {shareFeedback && (
              <p className="text-xs font-medium text-purple-700 text-center">
                {shareFeedback}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
