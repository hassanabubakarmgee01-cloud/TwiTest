import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookHeart,
  BookOpen,
  Check,
  ChevronLeft,
  Copy,
  Heart,
} from 'lucide-react';
import {
  BESTIE_BOOK_CHAPTERS,
  BestieChapter,
  BestieChapterId,
  BestieQuote,
} from '../../data/bestieBookData';

interface BestieBookScreenProps {
  favoriteQuoteIds: string[];
  onToggleFavorite: (quoteId: string, chapterId: BestieChapterId) => void;
  onBackHome: () => void;
}

type BookView = 'chapters' | 'reader' | 'favorites';

const NOTES_BATCH_SIZE = 50;

export const BestieBookScreen: React.FC<BestieBookScreenProps> = ({
  favoriteQuoteIds,
  onToggleFavorite,
  onBackHome,
}) => {
  const [view, setView] = useState<BookView>('chapters');
  const [activeChapterId, setActiveChapterId] = useState<BestieChapterId>('ch1');
  const [visibleCount, setVisibleCount] = useState<number>(NOTES_BATCH_SIZE);
  const [targetQuoteId, setTargetQuoteId] = useState<string | null>(null);
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null);

  const noteRefs = useRef<Record<string, HTMLElement | null>>({});
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const favoriteSet = useMemo(
    () => new Set(favoriteQuoteIds),
    [favoriteQuoteIds]
  );

  const activeChapter: BestieChapter = useMemo(
    () =>
      BESTIE_BOOK_CHAPTERS.find((c) => c.id === activeChapterId) ||
      BESTIE_BOOK_CHAPTERS[0],
    [activeChapterId]
  );

  const visibleQuotes = useMemo(
    () => activeChapter.quotes.slice(0, visibleCount),
    [activeChapter, visibleCount]
  );

  const favoriteItems = useMemo(() => {
    const items: Array<{ chapter: BestieChapter; quote: BestieQuote }> = [];
    for (const chapter of BESTIE_BOOK_CHAPTERS) {
      for (const quote of chapter.quotes) {
        if (favoriteSet.has(quote.id)) {
          items.push({ chapter, quote });
        }
      }
    }
    return items;
  }, [favoriteSet]);

  // Smoothly reveal more notes as the reader scrolls down
  useEffect(() => {
    if (view !== 'reader') return;
    const sentinel = loadMoreRef.current;
    if (!sentinel) return;
    if (visibleCount >= activeChapter.quotes.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) =>
            Math.min(activeChapter.quotes.length, prev + NOTES_BATCH_SIZE)
          );
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [view, visibleCount, activeChapter.quotes.length]);

  useEffect(() => {
    if (view === 'reader' && targetQuoteId) {
      const el = noteRefs.current[targetQuoteId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTargetQuoteId(null);
      }
    } else if (view === 'reader' && !targetQuoteId) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [view, activeChapterId, targetQuoteId, visibleCount]);

  const handleOpenChapter = (
    chapterId: BestieChapterId,
    focusQuoteId?: string
  ) => {
    const chapter =
      BESTIE_BOOK_CHAPTERS.find((c) => c.id === chapterId) ||
      BESTIE_BOOK_CHAPTERS[0];
    let initialBatch = NOTES_BATCH_SIZE;
    if (focusQuoteId) {
      const idx = chapter.quotes.findIndex((q) => q.id === focusQuoteId);
      if (idx >= 0) {
        initialBatch = Math.min(
          chapter.quotes.length,
          Math.max(NOTES_BATCH_SIZE, idx + 20)
        );
      }
    }

    setActiveChapterId(chapterId);
    setVisibleCount(initialBatch);
    setTargetQuoteId(focusQuoteId || null);
    setView('reader');
  };

  const handleCopyQuote = async (quote: BestieQuote) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(quote.text);
      } else {
        const el = document.createElement('textarea');
        el.value = quote.text;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedQuoteId(quote.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedQuoteId((curr) => (curr === quote.id ? null : curr));
      }, 2000);
    } catch {
      // Ignore clipboard failures if blocked by browser
    }
  };

  const currentChapterIdx = BESTIE_BOOK_CHAPTERS.findIndex(
    (c) => c.id === activeChapter.id
  );
  const nextChapter =
    currentChapterIdx >= 0 &&
    currentChapterIdx < BESTIE_BOOK_CHAPTERS.length - 1
      ? BESTIE_BOOK_CHAPTERS[currentChapterIdx + 1]
      : null;

  return (
    <div className="w-full max-w-lg mx-auto min-h-screen bg-gradient-to-br from-[#F472B6] via-[#C084FC] to-[#7C3AED] text-white px-5 pt-6 pb-24 flex flex-col">
      {/* Chapters Cover Shelf */}
      {view === 'chapters' && (
        <>
          <header className="flex items-center justify-between gap-3 mb-6">
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Home
            </button>

            <button
              type="button"
              onClick={() => setView('favorites')}
              className="min-h-[44px] px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[#7E3AF2] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Heart
                className={`w-4 h-4 ${
                  favoriteQuoteIds.length > 0
                    ? 'fill-pink-500 text-pink-500'
                    : 'text-purple-600'
                }`}
              />
              <span>Saved</span>
              <span className="font-mono-tabular">({favoriteQuoteIds.length})</span>
            </button>
          </header>

          <div className="mb-6 space-y-2 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-xs mb-1">
              <BookHeart className="w-6 h-6 text-white" />
            </div>
            <h1 className="font-diary text-3xl font-bold tracking-tight text-white">
              Bestie Note Book
            </h1>
            <p className="text-xs sm:text-sm text-white/90 max-w-xs mx-auto leading-relaxed">
              A sweet love diary of unspoken feelings, shared memories, and soft romantic notes.
            </p>
          </div>

          {/* 3 Tappable Chapter Covers */}
          <div className="space-y-4 flex-1">
            {BESTIE_BOOK_CHAPTERS.map((chapter) => {
              const savedInChapter = chapter.quotes.filter((q) =>
                favoriteSet.has(q.id)
              ).length;

              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => handleOpenChapter(chapter.id)}
                  className={`w-full text-left rounded-3xl bg-gradient-to-br ${chapter.coverGradient} p-5 shadow-xl shadow-purple-950/20 border border-white/50 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div
                        className={`text-xs font-bold tracking-wide ${chapter.accentText} opacity-80`}
                      >
                        {chapter.numberLabel}
                      </div>
                      <h2
                        className={`font-diary text-xl sm:text-2xl font-bold leading-snug ${chapter.accentText}`}
                      >
                        {chapter.title}
                      </h2>
                      <p
                        className={`text-xs leading-relaxed ${chapter.accentText} opacity-90`}
                      >
                        {chapter.coverDescription}
                      </p>
                    </div>

                    <div className="w-11 h-11 rounded-2xl bg-white/65 flex items-center justify-center shrink-0 shadow-xs">
                      <BookOpen className={`w-5 h-5 ${chapter.accentText}`} />
                    </div>
                  </div>

                  <div
                    className={`mt-4 pt-3 border-t border-white/45 flex items-center justify-between text-xs font-bold ${chapter.accentText}`}
                  >
                    <span>
                      {savedInChapter > 0
                        ? `${savedInChapter} saved with heart`
                        : `Open ${chapter.numberLabel}`}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      Read Notes
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Chapter Notes Displayed One by One */}
      {view === 'reader' && (
        <>
          <header className="flex items-center justify-between gap-3 mb-5">
            <button
              type="button"
              onClick={() => setView('chapters')}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              Chapters
            </button>

            <button
              type="button"
              onClick={() => setView('favorites')}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white/95 hover:bg-white text-[#7E3AF2] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Heart
                className={`w-4 h-4 ${
                  favoriteQuoteIds.length > 0
                    ? 'fill-pink-500 text-pink-500'
                    : 'text-purple-600'
                }`}
              />
              <span className="font-mono-tabular">{favoriteQuoteIds.length}</span>
            </button>
          </header>

          {/* Chapter Title Banner */}
          <div className="mb-6 text-center space-y-1.5">
            <div className="text-xs font-bold text-white/85">
              {activeChapter.numberLabel}
            </div>
            <h1 className="font-diary text-2xl sm:text-3xl font-bold text-white leading-snug">
              {activeChapter.title}
            </h1>
            <p className="text-xs text-white/90 max-w-xs mx-auto">
              {activeChapter.coverDescription}
            </p>
          </div>

          {/* All Notes Listed One by One (No Note Numbers) */}
          <div className="space-y-4 flex-1">
            {visibleQuotes.map((quote) => {
              const isFavorite = favoriteSet.has(quote.id);
              return (
                <article
                  key={quote.id}
                  ref={(el) => {
                    noteRefs.current[quote.id] = el;
                  }}
                  className="diary-paper rounded-3xl border border-pink-100 shadow-lg shadow-purple-950/15 px-5 py-5 text-[#3B1053] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-pink-200/60">
                    <span className="text-xs font-bold text-pink-700">
                      {quote.noteTag}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        onToggleFavorite(quote.id, activeChapter.id)
                      }
                      aria-pressed={isFavorite}
                      aria-label={
                        isFavorite
                          ? 'Remove quote from favorites'
                          : 'Save quote to favorites'
                      }
                      className={`min-h-[40px] px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                        isFavorite
                          ? 'bg-pink-500 text-white shadow-xs'
                          : 'bg-pink-50 hover:bg-pink-100 text-pink-700'
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          isFavorite
                            ? 'fill-white text-white'
                            : 'text-pink-500'
                        }`}
                      />
                      {isFavorite ? 'Saved' : 'Heart'}
                    </button>
                  </div>

                  <p className="font-diary text-[18px] sm:text-[19px] font-medium leading-[1.7] text-[#2E0F54]">
                    &ldquo;{quote.text}&rdquo;
                  </p>

                  <div className="pt-2 border-t border-pink-200/60 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleCopyQuote(quote)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        copiedQuoteId === quote.id
                          ? 'bg-emerald-500 text-white'
                          : 'bg-purple-50 hover:bg-purple-100 text-purple-900'
                      }`}
                    >
                      {copiedQuoteId === quote.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-purple-700" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {visibleCount < activeChapter.quotes.length && (
            <div ref={loadMoreRef} className="pt-5 text-center">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) =>
                    Math.min(activeChapter.quotes.length, prev + NOTES_BATCH_SIZE)
                  )
                }
                className="min-h-[44px] px-5 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold cursor-pointer"
              >
                Read more notes
              </button>
            </div>
          )}

          {/* End of Chapter Navigation */}
          <div className="pt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setView('chapters')}
              className="min-h-[44px] px-4 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" />
              All Chapters
            </button>

            {nextChapter && (
              <button
                type="button"
                onClick={() => handleOpenChapter(nextChapter.id)}
                className="min-h-[44px] px-5 py-2 rounded-full bg-white hover:bg-purple-50 text-[#7E3AF2] text-xs font-extrabold shadow-md inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                Open {nextChapter.numberLabel}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </>
      )}

      {/* Saved Favorite Quotes View */}
      {view === 'favorites' && (
        <>
          <header className="flex items-center justify-between gap-3 mb-6">
            <button
              type="button"
              onClick={() => setView('chapters')}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              Chapters
            </button>

            <h1 className="font-diary text-xl font-bold text-white truncate">
              Saved Quotes
            </h1>

            <span className="min-h-[44px] px-3 py-2 rounded-full bg-white/15 text-white text-xs font-bold font-mono-tabular inline-flex items-center shrink-0">
              {favoriteItems.length}
            </span>
          </header>

          {favoriteItems.length === 0 ? (
            <div className="diary-paper rounded-3xl p-7 text-center text-[#3B1053] shadow-xl space-y-4 my-auto">
              <Heart className="w-10 h-10 text-pink-400 mx-auto" />
              <div className="space-y-1.5">
                <h2 className="font-diary text-xl font-bold">
                  No Favorite Quotes Yet
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                  Open any chapter and tap the Heart button on notes you love to keep them here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView('chapters')}
                className="min-h-[44px] px-5 py-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-white text-xs font-extrabold cursor-pointer"
              >
                Explore Chapters
              </button>
            </div>
          ) : (
            <div className="space-y-3.5 flex-1">
              {favoriteItems.map(({ chapter, quote }) => (
                <article
                  key={quote.id}
                  className="diary-paper rounded-3xl p-5 shadow-lg text-[#2E0F54] space-y-3 border border-pink-100"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-pink-700">
                      {chapter.numberLabel} · {quote.noteTag}
                    </span>

                    <button
                      type="button"
                      aria-label="Remove from saved quotes"
                      onClick={() => onToggleFavorite(quote.id, chapter.id)}
                      className="min-h-[40px] min-w-[40px] rounded-full hover:bg-pink-50 flex items-center justify-center cursor-pointer"
                    >
                      <Heart className="w-4 h-4 fill-pink-500 text-pink-500" />
                    </button>
                  </div>

                  <p className="font-diary text-[18px] font-medium leading-[1.7] text-[#2E0F54]">
                    &ldquo;{quote.text}&rdquo;
                  </p>

                  <div className="pt-2 border-t border-pink-200/60 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleOpenChapter(chapter.id, quote.id)}
                      className="min-h-[40px] text-xs font-extrabold text-[#7E3AF2] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      Read in {chapter.numberLabel}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyQuote(quote)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        copiedQuoteId === quote.id
                          ? 'bg-emerald-500 text-white'
                          : 'bg-purple-50 hover:bg-purple-100 text-purple-900'
                      }`}
                    >
                      {copiedQuoteId === quote.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-purple-700" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
