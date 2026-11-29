import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Film,
  History,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Play,
  Search,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { CHARACTER_ASSETS, QUIZ_TESTS, QuizTest } from '../../data/twitestData';
import { EditHistoryItem, SavedQuizResult, UserProfileDoc } from '../../firebase';
import {
  getAccountSummary,
  inferGenderFromProfile,
  TwinGender,
} from '../../utils/accountDisplay';
import { PWAInstallButton } from './PWAInstallButton';

type HistoryFilter = 'all' | 'image' | 'video';

interface HomeScreenProps {
  onStartQuiz: (test: QuizTest) => void;
  onOpenGallery: () => void;
  onOpenProfile: () => void;
  authUser: User | null;
  userProfile: UserProfileDoc | null;
  guestPhotoUrl: string | null;
  guestGender: TwinGender;
  savedResults: SavedQuizResult[];
  editHistory: EditHistoryItem[];
  onOpenHistoryItem: (item: EditHistoryItem) => void;
  onDeleteHistoryItem: (historyId: string) => void;
  onSignOut: () => void;
  onOpenAuth: () => void;
}

const WhoIsMoreSketch: React.FC = () => (
  <svg viewBox="0 0 96 72" className="w-20 h-16" fill="none" stroke="#8B3A62" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <path d="M44 13c0-3.5 3-6 6.2-6s5.8 2.2 5.8 5c0 2.6-2 3.8-4 5-1.6 1-2 2-2 3.5" />
    <circle cx="50" cy="25" r="1.1" fill="#8B3A62" />
    <circle cx="28" cy="34" r="9" />
    <path d="M21 31c1.5-5 12-5.5 14 0" />
    <circle cx="25.5" cy="34.5" r="0.8" fill="#8B3A62" />
    <circle cx="30.5" cy="34.5" r="0.8" fill="#8B3A62" />
    <path d="M26 38c1.5 1.2 3 1.2 4.5 0" />
    <path d="M18 59c0-7.5 4.2-12 10-12s10 4.5 10 12" />
    <path d="M35 48l5-5" />
    <circle cx="68" cy="34" r="9" />
    <path d="M59 35c0-6.5 4-10 9-10s9 3.5 9 10" />
    <circle cx="65.5" cy="34.5" r="0.8" fill="#8B3A62" />
    <circle cx="70.5" cy="34.5" r="0.8" fill="#8B3A62" />
    <path d="M66 38c1.5 1.2 3 1.2 4.5 0" />
    <path d="M58 59c0-7.5 4.2-12 10-12s10 4.5 10 12" />
    <path d="M61 48l-5-5" />
  </svg>
);

const TwinQuizSketch: React.FC = () => (
  <svg viewBox="0 0 96 72" className="w-20 h-16" fill="none" stroke="#4C1D95" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <rect x="26" y="13" width="38" height="46" rx="4" />
    <rect x="32" y="21" width="9" height="9" rx="1.5" />
    <path d="M34 25.5l2 2 3.8-4" />
    <line x1="46" y1="24" x2="57" y2="24" />
    <line x1="46" y1="29" x2="55" y2="29" />
    <line x1="32" y1="38" x2="56" y2="38" />
    <line x1="32" y1="45" x2="46" y2="45" />
    <path d="M49 52l14-14 4.5 4.5-14 14-5.5 1z" fill="#EDE9FE" />
  </svg>
);

const BestieTestSketch: React.FC = () => (
  <svg viewBox="0 0 96 72" className="w-20 h-16" fill="none" stroke="#9D174D" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <path d="M36 22l3.8 8.2 9 1.2-6.6 6.2 1.6 9-7.8-4.3-7.8 4.3 1.6-9-6.6-6.2 9-1.2z" fill="#FBCFE8" />
    <path d="M59 27l3 6.5 7.2 1-5.2 4.9 1.3 7.2-6.3-3.4-6.3 3.4 1.3-7.2-5.2-4.9 7.2-1z" fill="#F9A8D4" />
    <path d="M22 18l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5z" />
    <path d="M72 48l1.2 2.4 2.4 1.2-2.4 1.2-1.2 2.4-1.2-2.4-2.4-1.2 2.4-1.2z" />
  </svg>
);

const CrushTestSketch: React.FC = () => (
  <svg viewBox="0 0 96 72" className="w-20 h-16" fill="none" stroke="#6D28D9" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <path d="M48 16l5.6 11.4 12.6 1.8-9.1 8.8 2.2 12.5L48 44.6 36.7 50.5l2.2-12.5-9.1-8.8 12.6-1.8z" fill="#F3E8FF" />
    <circle cx="44.5" cy="33" r="1.1" fill="#6D28D9" />
    <circle cx="51.5" cy="33" r="1.1" fill="#6D28D9" />
    <path d="M44.5 37.5c2 1.8 5 1.8 7 0" />
    <line x1="25" y1="22" x2="29" y2="25" />
    <line x1="71" y1="22" x2="67" y2="25" />
    <line x1="24" y1="45" x2="28" y2="43" />
    <line x1="72" y1="45" x2="68" y2="43" />
    <path d="M27 52l1.6 3.2 3.2 1.6-3.2 1.6-1.6 3.2-1.6-3.2-3.2-1.6 3.2-1.6z" />
    <path d="M70 12l1.4 2.8 2.8 1.4-2.8 1.4-1.4 2.8-1.4-2.8-2.8-1.4 2.8-1.4z" />
  </svg>
);

const CARD_THEMES: Record<
  QuizTest['id'],
  {
    bgClass: string;
    titleClass: string;
    subClass: string;
    Sketch: React.FC;
  }
> = {
  'who-is-more': {
    bgClass: 'bg-gradient-to-b from-[#FBCFE8] to-[#F9A8D4]',
    titleClass: 'text-[#3B0A3E]',
    subClass: 'text-[#6B2158]',
    Sketch: WhoIsMoreSketch,
  },
  'twin-quiz': {
    bgClass: 'bg-gradient-to-b from-[#C4B5FD] to-[#9F7AEA]',
    titleClass: 'text-[#1E084B]',
    subClass: 'text-[#3B1D7A]',
    Sketch: TwinQuizSketch,
  },
  'bestie-test': {
    bgClass: 'bg-gradient-to-b from-[#FBCFE8] to-[#F9A8D4]',
    titleClass: 'text-[#3B0A3E]',
    subClass: 'text-[#6B2158]',
    Sketch: BestieTestSketch,
  },
  'crush-test': {
    bgClass: 'bg-gradient-to-br from-[#FBCFE8] via-[#D8B4FE] to-[#A78BFA]',
    titleClass: 'text-[#2E0F54]',
    subClass: 'text-[#4C1D95]',
    Sketch: CrushTestSketch,
  },
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onStartQuiz,
  onOpenGallery,
  onOpenProfile,
  authUser,
  userProfile,
  guestPhotoUrl,
  guestGender,
  savedResults,
  editHistory,
  onOpenHistoryItem,
  onDeleteHistoryItem,
  onSignOut,
  onOpenAuth,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [accountOpen, setAccountOpen] = useState(false);

  const greetingName = useMemo(() => {
    if (!userProfile?.displayName) return 'Twins';
    const first = userProfile.displayName.trim().split(/\s+/)[0];
    return first || 'Twins';
  }, [userProfile]);

  const resolvedGender = userProfile
    ? userProfile.gender ||
      inferGenderFromProfile(
        userProfile.displayName,
        userProfile.email,
        userProfile.photoURL
      )
    : guestGender;

  const avatarSrc =
    userProfile?.photoURL ||
    guestPhotoUrl ||
    (resolvedGender === 'boy'
      ? CHARACTER_ASSETS.boyAvatar
      : CHARACTER_ASSETS.girlAvatar);
  const accountSummary = getAccountSummary(authUser, userProfile);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return QUIZ_TESTS;
    return QUIZ_TESTS.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return editHistory;
    return editHistory.filter((item) => item.mediaType === historyFilter);
  }, [editHistory, historyFilter]);

  return (
    <div className="w-full max-w-lg mx-auto min-h-screen bg-white sm:shadow-2xl sm:shadow-purple-950/10 pb-24 flex flex-col">
      {/* Top Gradient Header */}
      <header className="bg-gradient-to-r from-[#FCA5D8] via-[#C084FC] to-[#818CF8] px-5 pt-7 pb-14">
        <div className="flex items-center justify-between gap-3 mb-5">
          <h1 className="text-3xl font-extrabold tracking-tight text-white pt-2 leading-tight min-w-0">
            <span>Hi {greetingName.slice(0, -1)}</span>
            <span className="relative inline-block leading-[0.82]">
              <span
                aria-hidden="true"
                className="absolute -top-2 left-1/2 -translate-x-1/2 text-xs leading-none select-none pointer-events-none drop-shadow-xs"
              >
                ⭐
              </span>
              {greetingName.slice(-1)}
            </span>
            <span>,</span>
          </h1>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              aria-label="Open Account Menu"
              className="w-12 h-12 rounded-full bg-white/95 p-0.5 shadow-md overflow-hidden shrink-0 cursor-pointer transition-transform active:scale-95"
            >
              <img
                src={avatarSrc}
                alt="TwiTest Account Avatar"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-full"
              />
            </button>
          </div>
        </div>

        {/* Search Tests Pill */}
        <label className="relative block">
          <span className="sr-only">Search tests</span>
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tests..."
            className="w-full h-11 pl-11 pr-4 rounded-full bg-white text-sm text-slate-800 placeholder:text-slate-400 shadow-sm outline-none focus:ring-2 focus:ring-purple-300"
          />
        </label>
      </header>

      {/* Overlapping Get Started Banner */}
      <div className="px-3.5 -mt-8 relative z-10">
        <div className="relative rounded-full bg-gradient-to-r from-[#F9A8D4] via-[#C084FC] to-[#818CF8] px-5 py-3.5 shadow-lg shadow-purple-900/15 flex items-center justify-between gap-3 overflow-hidden">
          <svg viewBox="0 0 24 24" className="w-4 h-4 text-purple-900/35 absolute left-2 top-1.5 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 3l1.6 6.4L20 11l-6.4 1.6L12 19l-1.6-6.4L4 11l6.4-1.6z" />
          </svg>
          <svg viewBox="0 0 24 24" className="w-5 h-5 text-purple-950/35 absolute right-3 bottom-1 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 3l1.6 6.4L20 11l-6.4 1.6L12 19l-1.6-6.4L4 11l6.4-1.6z" />
          </svg>

          <div className="pl-2 min-w-0">
            <div className="text-base sm:text-lg font-extrabold text-white leading-tight truncate">
              Get Started -
            </div>
            <div className="text-[11px] sm:text-xs font-medium text-white/95 truncate">
              Create &amp; Edit Your Own Test
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenGallery}
            className="min-h-[42px] px-4 sm:px-5 py-2 rounded-full bg-white hover:bg-purple-50 text-[#7E3AF2] text-xs sm:text-sm font-extrabold shadow-md transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            Start Editing
          </button>
        </div>
      </div>

      {/* Horizontal Swipeable Editing History (Pictures & Videos) */}
      <section className="px-5 pt-3.5 pb-0 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base font-extrabold text-[#2E0F54] tracking-tight">
              History
            </h2>
            {filteredHistory.length > 0 && (
              <span className="text-[11px] font-extrabold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full font-mono-tabular">
                {filteredHistory.length}
              </span>
            )}
          </div>

          {/* All / Photos / Videos Filter Bar */}
          <div
            role="tablist"
            aria-label="Filter edit history"
            className="inline-flex items-center gap-0.5 rounded-full bg-purple-50 border border-purple-100 p-0.5 shrink-0"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'image', label: 'Photos' },
                { id: 'video', label: 'Videos' },
              ] as const
            ).map((tab) => {
              const active = historyFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setHistoryFilter(tab.id)}
                  className={`min-h-[28px] px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-xs'
                      : 'text-purple-900 hover:bg-purple-100/70'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <button
            type="button"
            onClick={
              editHistory.length > 0 && historyFilter !== 'all'
                ? () => setHistoryFilter('all')
                : onOpenGallery
            }
            className="w-full rounded-2xl bg-purple-50/75 hover:bg-purple-50 border border-purple-100 px-3 py-2 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pink-500 to-purple-600 text-white flex items-center justify-center shrink-0">
                {historyFilter === 'video' ? (
                  <Film className="w-4 h-4" />
                ) : historyFilter === 'image' ? (
                  <ImageIcon className="w-4 h-4" />
                ) : (
                  <History className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#2E0F54] truncate">
                  {historyFilter === 'image'
                    ? 'No edited photos yet'
                    : historyFilter === 'video'
                      ? 'No edited videos yet'
                      : 'No recent edits yet'}
                </div>
                <div className="text-[11px] font-medium text-slate-500 truncate">
                  {editHistory.length > 0 && historyFilter !== 'all'
                    ? 'Tap to view all your edited projects'
                    : 'Edited photos and videos slide here'}
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white border border-purple-200 text-[#7E3AF2] text-[11px] font-extrabold shrink-0">
              {editHistory.length > 0 && historyFilter !== 'all' ? 'Show All' : 'Edit Now'}
            </span>
          </button>
        ) : (
          <div className="flex flex-row items-stretch gap-2.5 overflow-x-auto pb-1 -mx-5 px-5 snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filteredHistory.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpenHistoryItem(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenHistoryItem(item);
                  }
                }}
                className="w-24 sm:w-28 shrink-0 snap-start rounded-xl bg-white border border-purple-100 overflow-hidden shadow-xs hover:shadow-md transition-all active:scale-[0.98] text-left relative cursor-pointer"
              >
                <div className="relative h-14 w-full bg-slate-900 overflow-hidden">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.fileName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-pink-400 to-purple-600 flex items-center justify-center text-white">
                      {item.mediaType === 'video' ? (
                        <Film className="w-4 h-4" />
                      ) : (
                        <ImageIcon className="w-4 h-4" />
                      )}
                    </div>
                  )}

                  {/* Photo / Video Type Icon Badge */}
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-white text-[9px] font-bold inline-flex items-center gap-0.5">
                    {item.mediaType === 'video' ? (
                      <Film className="w-2.5 h-2.5" />
                    ) : (
                      <ImageIcon className="w-2.5 h-2.5" />
                    )}
                  </span>

                  {/* Video Play Overlay */}
                  {item.mediaType === 'video' && (
                    <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white shadow">
                        <Play className="w-3 h-3 fill-white ml-0.5" />
                      </span>
                    </span>
                  )}

                  {/* Remove History Item Button */}
                  <button
                    type="button"
                    aria-label={`Remove ${item.fileName} from history`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteHistoryItem(item.id);
                    }}
                    className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>

                <div className="px-2 py-1.5 space-y-0.5">
                  <div className="text-[11px] font-extrabold text-[#2E0F54] truncate leading-tight">
                    {item.fileName}
                  </div>
                  <div className="text-[10px] font-semibold text-purple-700 truncate leading-tight">
                    {item.summary}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Main White Body: Make Your Day 2x2 Grid */}
      <section className="px-5 pt-2.5 pb-4 flex-1 space-y-3">
        <h2 className="text-xl font-extrabold text-[#2E0F54] tracking-tight">
          Make Your Day
        </h2>

        {filteredTests.length === 0 ? (
          <div className="rounded-3xl bg-purple-50 p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-purple-900">
              No tests match &ldquo;{searchQuery}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[40px] px-4 py-2 rounded-full bg-purple-600 text-white text-xs font-bold cursor-pointer"
            >
              Show All Tests
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {filteredTests.map((test) => {
              const theme = CARD_THEMES[test.id];
              const Sketch = theme.Sketch;
              return (
                <button
                  key={test.id}
                  type="button"
                  onClick={() => onStartQuiz(test)}
                  className={`${theme.bgClass} rounded-3xl p-4 pt-5 pb-5 shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5 active:scale-[0.98] flex flex-col items-center justify-between text-center min-h-[178px] cursor-pointer`}
                >
                  <div className="flex-1 flex items-center justify-center">
                    <Sketch />
                  </div>
                  <div className="space-y-1 pt-2">
                    <div className={`text-base sm:text-lg font-extrabold leading-tight ${theme.titleClass}`}>
                      {test.title}
                    </div>
                    <div className={`text-[11px] sm:text-xs font-medium leading-snug ${theme.subClass}`}>
                      {test.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Account & Recent Quiz Scores Modal */}
      {accountOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6"
          onClick={() => setAccountOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={avatarSrc}
                  alt="Profile avatar"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-purple-200 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-base font-extrabold text-slate-900 truncate">
                    {userProfile ? userProfile.displayName : 'Guest Player'}
                  </div>
                  <div className="text-xs text-slate-500 truncate font-mono-tabular">
                    {userProfile
                      ? `${accountSummary.providerLabel} · ${accountSummary.maskedIdentifier}`
                      : 'Sign in to save your quiz scores'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close account modal"
                onClick={() => setAccountOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {userProfile && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-purple-600" />
                  Recent Saved Scores
                </div>
                {savedResults.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-2xl bg-purple-50 p-3">
                    Complete any 5-question quiz to save your winner score here!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {savedResults.slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className="rounded-2xl bg-purple-50 px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="font-bold text-slate-900">{r.testTitle}</span>
                        <span className="font-semibold text-purple-700">
                          {r.winner === 'tie'
                            ? `Tie (${r.scoreA}-${r.scoreB})`
                            : `Option ${r.winner} (${r.scoreA}-${r.scoreB})`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  onOpenProfile();
                }}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-900 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <UserIcon className="w-4 h-4 text-purple-600" />
                Edit My Profile Picture
              </button>

              {userProfile ? (
                <button
                  type="button"
                  onClick={() => {
                    setAccountOpen(false);
                    onSignOut();
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out (Return to Login)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAccountOpen(false);
                    onOpenAuth();
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  Go to Sign In / Log In Screen
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
