import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { CHARACTER_ASSETS, QuizTest } from '../../data/twitestData';

export interface QuizOutcome {
  testTitle: string;
  featuredQuestion: string;
  scoreA: number;
  scoreB: number;
  winner: 'A' | 'B';
}

interface QuizScreenProps {
  test: QuizTest;
  onBack: () => void;
  onComplete: (outcome: QuizOutcome) => void;
}

export const QuizScreen: React.FC<QuizScreenProps> = ({
  test,
  onBack,
  onComplete,
}) => {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<'A' | 'B' | null>(null);
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);

  const total = test.questions.length;
  const currentQuestion = test.questions[questionIndex];
  const progressPct = ((questionIndex + 1) / total) * 100;

  const handleNext = () => {
    if (!selectedChoice) return;
    const nextA = selectedChoice === 'A' ? scoreA + 1 : scoreA;
    const nextB = selectedChoice === 'B' ? scoreB + 1 : scoreB;

    if (questionIndex + 1 < total) {
      setScoreA(nextA);
      setScoreB(nextB);
      setQuestionIndex((i) => i + 1);
      setSelectedChoice(null);
    } else {
      onComplete({
        testTitle: test.title,
        featuredQuestion: test.questions[0],
        scoreA: nextA,
        scoreB: nextB,
        winner: nextA >= nextB ? 'A' : 'B',
      });
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-28 space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
          {test.title}
        </h1>

        <span className="text-xs font-mono-tabular font-semibold text-white/95 min-w-[44px] text-right">
          {questionIndex + 1} / {total}
        </span>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2.5 rounded-full bg-white/25 overflow-hidden">
        <div
          className="h-full bg-white rounded-full transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Question Card */}
      <div className="rounded-3xl bg-white/95 text-slate-900 p-6 sm:p-8 shadow-xl shadow-purple-950/15 text-center space-y-2">
        <div className="text-xs font-semibold text-purple-600">
          Question {questionIndex + 1} of {total}
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 text-balance">
          {currentQuestion}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500">
          Tap Option A or Option B to cast your vote
        </p>
      </div>

      {/* Two Character Choice Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Option A: Boy */}
        <button
          type="button"
          onClick={() => setSelectedChoice('A')}
          className={`relative text-left rounded-3xl p-4 sm:p-5 transition-all cursor-pointer bg-white/95 shadow-lg ${
            selectedChoice === 'A'
              ? 'ring-4 ring-white shadow-2xl scale-[1.01]'
              : 'hover:bg-white opacity-95 hover:opacity-100'
          }`}
        >
          {selectedChoice === 'A' && (
            <span className="absolute top-4 right-4 w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center shadow-md z-10">
              <Check className="w-4 h-4" />
            </span>
          )}
          <div className="aspect-square rounded-2xl overflow-hidden bg-purple-100 mb-3.5">
            <img
              src={CHARACTER_ASSETS.boyAvatar}
              alt="Option A Boy cartoon face"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-lg font-extrabold text-slate-900">Option A</div>
              <div className="text-xs text-slate-500">Boy · Blue Hoodie</div>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-purple-700">
              Score: {scoreA}
            </span>
          </div>
        </button>

        {/* Option B: Girl */}
        <button
          type="button"
          onClick={() => setSelectedChoice('B')}
          className={`relative text-left rounded-3xl p-4 sm:p-5 transition-all cursor-pointer bg-white/95 shadow-lg ${
            selectedChoice === 'B'
              ? 'ring-4 ring-white shadow-2xl scale-[1.01]'
              : 'hover:bg-white opacity-95 hover:opacity-100'
          }`}
        >
          {selectedChoice === 'B' && (
            <span className="absolute top-4 right-4 w-8 h-8 rounded-full bg-pink-500 text-white flex items-center justify-center shadow-md z-10">
              <Check className="w-4 h-4" />
            </span>
          )}
          <div className="aspect-square rounded-2xl overflow-hidden bg-pink-100 mb-3.5">
            <img
              src={CHARACTER_ASSETS.girlAvatar}
              alt="Option B Girl cartoon face"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-lg font-extrabold text-slate-900">Option B</div>
              <div className="text-xs text-slate-500">Girl · Pink T-Shirt</div>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-pink-600">
              Score: {scoreB}
            </span>
          </div>
        </button>
      </div>

      {/* Bottom Primary Button */}
      <button
        type="button"
        disabled={!selectedChoice}
        onClick={handleNext}
        className="w-full min-h-[54px] rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-900/40 disabled:text-white/60 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
      >
        {questionIndex + 1 < total ? 'Next Question' : 'See Result'}
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
};
