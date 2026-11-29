import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface SplashIntroScreenProps {
  onComplete: () => void;
  durationMs?: number;
}

const UPLOADED_MASCOT_ASSET =
  '/assets/aistudio/WhatsApp_Image_2026-11-27_at_8.32.14_AM__1__58f5ae78.jpeg';

export const SplashIntroScreen: React.FC<SplashIntroScreenProps> = ({
  onComplete,
  durationMs = 10000,
}) => {
  const [fadingOut, setFadingOut] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const fadeDelay = Math.max(0, durationMs - 450);
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, fadeDelay);

    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, durationMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [durationMs]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-b from-[#FFC0DF] via-[#CD7CF0] to-[#7D5DF6] px-5 py-6 transition-opacity duration-500 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ambient soft glow orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-16 h-72 w-72 rounded-full bg-pink-200/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-violet-400/35 blur-3xl"
      />

      {/* Center Splash Frame */}
      <div className="relative w-full max-w-sm rounded-[40px] bg-gradient-to-b from-[#FFBADB] via-[#DF8AD8] to-[#845EF7] border border-white/30 shadow-[0_28px_70px_rgba(76,29,149,0.28)] px-6 py-12 sm:py-14 flex flex-col items-center text-center overflow-hidden">
        {/* Twinkling background sparkles */}
        <Sparkles
          aria-hidden="true"
          className="splash-sparkle absolute top-10 left-8 w-5 h-5 text-white/75"
        />
        <Sparkles
          aria-hidden="true"
          className="splash-sparkle splash-delay-5 absolute top-16 right-8 w-4 h-4 text-pink-100/80"
        />
        <Sparkles
          aria-hidden="true"
          className="splash-sparkle splash-delay-6 absolute bottom-20 left-10 w-4 h-4 text-purple-100/75"
        />

        {/* Exact Sketched Cartoon from User's Image */}
        <div className="splash-float splash-fade-up splash-delay-1 mb-4">
          <div className="splash-mascot-frame">
            <img
              src={UPLOADED_MASCOT_ASSET}
              alt="TwiTest sketched twin mascot"
              loading="eager"
              decoding="sync"
              draggable={false}
              className="splash-mascot-img"
            />
          </div>
        </div>

        {/* Brand Wordmark */}
        <h1 className="splash-fade-up splash-delay-2 font-display text-5xl sm:text-[54px] font-extrabold text-white tracking-tight leading-none drop-shadow-sm">
          TwiTest
        </h1>

        {/* Replaced Twin Test with Edit/Enjoy */}
        <p className="splash-fade-up splash-delay-3 mt-3 text-lg sm:text-xl font-medium text-white/95 tracking-wide">
          Edit/Enjoy
        </p>

        {/* Replaced Get Started with Make Fashionable + Amazing Moment */}
        <div className="splash-fade-up splash-delay-4 mt-9 px-5 py-3 rounded-2xl bg-white/18 backdrop-blur-md border border-white/35 shadow-sm">
          <p className="font-display text-base sm:text-lg font-bold text-white tracking-wide leading-snug">
            Make Fashionable + Amazing Moment
          </p>
        </div>

        {/* Subtle 10-second progress indicator */}
        <div className="mt-10 w-36 h-1.5 rounded-full bg-white/25 overflow-hidden">
          <div className="splash-progress-bar h-full w-full rounded-full bg-white" />
        </div>
      </div>
    </div>
  );
};
