import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Home, SlidersHorizontal, Trophy, User as UserIcon } from 'lucide-react';
import { AuthScreen } from './components/twitest/AuthScreen';
import { BestieBookScreen } from './components/twitest/BestieBookScreen';
import { EditingScreen } from './components/twitest/EditingScreen';
import { GalleryScreen } from './components/twitest/GalleryScreen';
import { HomeScreen } from './components/twitest/HomeScreen';
import {
  ProfileScreen,
  ProfileUpdatePayload,
} from './components/twitest/ProfileScreen';
import { QuizOutcome, QuizScreen } from './components/twitest/QuizScreen';
import { ResultScreen } from './components/twitest/ResultScreen';
import { SplashIntroScreen } from './components/twitest/SplashIntroScreen';
import { TwinCollageScreen } from './components/twitest/TwinCollageScreen';
import { OfflineIndicator } from './components/twitest/PWAInstallButton';
import { BestieChapterId } from './data/bestieBookData';
import {
  PHONE_GALLERY_PHOTOS,
  QUIZ_TESTS,
  QuizTest,
} from './data/twitestData';
import {
  auth,
  deleteCustomPreset,
  deleteEditHistoryItem,
  EditHistoryItem,
  saveCustomPreset,
  saveEditHistoryItem,
  SavedQuizResult,
  saveQuizResult,
  signInWithFacebookAccount,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeCustomPresets,
  subscribeEditHistory,
  subscribeFavoriteQuotes,
  subscribeUserQuizResults,
  syncUserProfile,
  toggleFavoriteQuote,
  updateUserProfileDetails,
  UserProfileDoc,
} from './firebase';
import { CustomLookPreset, MediaType } from './types/editor';
import { TwinGender } from './utils/accountDisplay';

type AppScreen =
  | 'home'
  | 'quiz'
  | 'result'
  | 'bestie-book'
  | 'gallery'
  | 'editor'
  | 'collage'
  | 'profile';

const GUEST_PHOTO_KEY = 'twitest_guest_photo';
const GUEST_GENDER_KEY = 'twitest_guest_gender';
const GUEST_FAVORITE_QUOTES_KEY = 'twitest_bestie_favorite_quotes';
const GUEST_EDIT_HISTORY_KEY = 'twitest_edit_history';
const GUEST_CUSTOM_PRESETS_KEY = 'twitest_custom_presets';

function readGuestEditHistory(): EditHistoryItem[] {
  try {
    const raw = localStorage.getItem(GUEST_EDIT_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is EditHistoryItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        (item.mediaType === 'image' || item.mediaType === 'video') &&
        typeof item.fileName === 'string'
    );
  } catch {
    return [];
  }
}

function readGuestCustomPresets(): CustomLookPreset[] {
  try {
    const raw = localStorage.getItem(GUEST_CUSTOM_PRESETS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomLookPreset =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.presetId === 'string' &&
        Boolean(item.adjustments)
    );
  } catch {
    return [];
  }
}

export default function App() {
  const sessionMediaUrlsRef = useRef<Record<string, string>>({});
  const pendingNicknameRef = useRef<string | undefined>(undefined);
  const pendingGenderRef = useRef<TwinGender | undefined>(undefined);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [savedResults, setSavedResults] = useState<SavedQuizResult[]>([]);
  const [showSplashIntro, setShowSplashIntro] = useState(true);
  const [showAuth, setShowAuth] = useState(false);
  const [guestPhotoUrl, setGuestPhotoUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(GUEST_PHOTO_KEY);
    } catch {
      return null;
    }
  });
  const [guestGender, setGuestGender] = useState<TwinGender>(() => {
    try {
      const saved = localStorage.getItem(GUEST_GENDER_KEY);
      return saved === 'boy' ? 'boy' : 'girl';
    } catch {
      return 'girl';
    }
  });
  const [favoriteQuoteIds, setFavoriteQuoteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(GUEST_FAVORITE_QUOTES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [editHistory, setEditHistory] = useState<EditHistoryItem[]>(readGuestEditHistory);
  const [customPresets, setCustomPresets] = useState<CustomLookPreset[]>(readGuestCustomPresets);

  const [screen, setScreen] = useState<AppScreen>('home');
  const [activeTest, setActiveTest] = useState<QuizTest>(QUIZ_TESTS[0]);
  const [quizKey, setQuizKey] = useState<number>(0);
  const [outcome, setOutcome] = useState<QuizOutcome | null>(null);

  const [editorSessionId, setEditorSessionId] = useState<string>(
    () => `edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const [editorMediaType, setEditorMediaType] = useState<MediaType>('image');
  const [editorSourceUrl, setEditorSourceUrl] = useState<string>(PHONE_GALLERY_PHOTOS[0].url);
  const [editorFileName, setEditorFileName] = useState<string>('window-light-portrait.jpg');

  useEffect(() => {
    let unsubResults: (() => void) | null = null;
    let unsubFavorites: (() => void) | null = null;
    let unsubHistory: (() => void) | null = null;
    let unsubPresets: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubResults) {
        unsubResults();
        unsubResults = null;
      }
      if (unsubFavorites) {
        unsubFavorites();
        unsubFavorites = null;
      }
      if (unsubHistory) {
        unsubHistory();
        unsubHistory = null;
      }
      if (unsubPresets) {
        unsubPresets();
        unsubPresets = null;
      }

      setAuthUser(user);

      if (user) {
        setShowAuth(false);
        try {
          const nick = pendingNicknameRef.current;
          const gender = pendingGenderRef.current;
          pendingNicknameRef.current = undefined;
          pendingGenderRef.current = undefined;
          const profile = await syncUserProfile(user, nick, gender);
          setUserProfile(profile);
        } catch (err) {
          console.error(err);
        }
        unsubResults = subscribeUserQuizResults(user.uid, setSavedResults);
        unsubFavorites = subscribeFavoriteQuotes(user.uid, setFavoriteQuoteIds);
        unsubHistory = subscribeEditHistory(user.uid, setEditHistory);
        unsubPresets = subscribeCustomPresets(user.uid, setCustomPresets);
      } else {
        setUserProfile(null);
        setSavedResults([]);
        setEditHistory(readGuestEditHistory());
        setCustomPresets(readGuestCustomPresets());
        try {
          const raw = localStorage.getItem(GUEST_FAVORITE_QUOTES_KEY);
          const parsed = raw ? JSON.parse(raw) : [];
          setFavoriteQuoteIds(
            Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []
          );
        } catch {
          setFavoriteQuoteIds([]);
        }
      }
    });

    return () => {
      unsubAuth();
      if (unsubResults) unsubResults();
      if (unsubFavorites) unsubFavorites();
      if (unsubHistory) unsubHistory();
      if (unsubPresets) unsubPresets();
    };
  }, []);

  const persistGuestHistory = (items: EditHistoryItem[]) => {
    try {
      const compact = items.slice(0, 16).map((item) => ({
        ...item,
        sourceUrl:
          item.sourceUrl &&
          !item.sourceUrl.startsWith('blob:') &&
          !item.sourceUrl.startsWith('data:') &&
          item.sourceUrl.length <= 2048
            ? item.sourceUrl
            : '',
      }));
      localStorage.setItem(GUEST_EDIT_HISTORY_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  };

  const persistGuestCustomPresets = (items: CustomLookPreset[]) => {
    try {
      localStorage.setItem(GUEST_CUSTOM_PRESETS_KEY, JSON.stringify(items.slice(0, 30)));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleGoogleSignIn = async (
    customNickname?: string,
    customGender?: TwinGender
  ) => {
    pendingNicknameRef.current = customNickname;
    pendingGenderRef.current = customGender;
    const user = await signInWithGoogleAccount();
    setShowAuth(false);
    setScreen('home');
    try {
      const profile = await syncUserProfile(user, customNickname, customGender);
      pendingNicknameRef.current = undefined;
      pendingGenderRef.current = undefined;
      setUserProfile(profile);
    } catch (err) {
      console.error(err);
    }
  };

  const handleFacebookSignIn = async (
    customNickname?: string,
    customGender?: TwinGender
  ) => {
    pendingNicknameRef.current = customNickname;
    pendingGenderRef.current = customGender;
    const user = await signInWithFacebookAccount();
    setShowAuth(false);
    setScreen('home');
    try {
      const profile = await syncUserProfile(user, customNickname, customGender);
      pendingNicknameRef.current = undefined;
      pendingGenderRef.current = undefined;
      setUserProfile(profile);
    } catch (err) {
      console.error(err);
    }
  };

  const handlePhoneVerified = async (
    user: User,
    customNickname?: string,
    customGender?: TwinGender
  ) => {
    pendingNicknameRef.current = customNickname;
    pendingGenderRef.current = customGender;
    setShowAuth(false);
    setScreen('home');
    try {
      const profile = await syncUserProfile(user, customNickname, customGender);
      pendingNicknameRef.current = undefined;
      pendingGenderRef.current = undefined;
      setUserProfile(profile);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setShowAuth(false);
    setScreen('home');
  };

  const handleSaveProfileInfo = async (updates: ProfileUpdatePayload) => {
    const cleanedName = updates.displayName?.trim().slice(0, 60);
    if (authUser) {
      const payload: {
        displayName?: string;
        photoURL?: string;
        gender?: TwinGender;
      } = {};
      if (cleanedName) payload.displayName = cleanedName;
      if (typeof updates.photoURL === 'string') payload.photoURL = updates.photoURL;
      if (updates.gender === 'boy' || updates.gender === 'girl') {
        payload.gender = updates.gender;
      }

      await updateUserProfileDetails(authUser.uid, payload);
      setUserProfile((prev) => (prev ? { ...prev, ...payload } : prev));
    } else {
      if (updates.gender === 'boy' || updates.gender === 'girl') {
        setGuestGender(updates.gender);
        try {
          localStorage.setItem(GUEST_GENDER_KEY, updates.gender);
        } catch {
          // Ignore storage quota errors
        }
      }
      if (typeof updates.photoURL === 'string') {
        setGuestPhotoUrl(updates.photoURL);
        try {
          localStorage.setItem(GUEST_PHOTO_KEY, updates.photoURL);
        } catch {
          // Ignore storage quota errors
        }
      }
    }
  };

  const handleStartQuiz = (test: QuizTest) => {
    if (test.id === 'bestie-test') {
      setScreen('bestie-book');
      return;
    }
    setActiveTest(test);
    setQuizKey((k) => k + 1);
    setScreen('quiz');
  };

  const handleToggleFavoriteQuote = (
    quoteId: string,
    chapterId: BestieChapterId
  ) => {
    const isAlreadyFav = favoriteQuoteIds.includes(quoteId);
    const nextIds = isAlreadyFav
      ? favoriteQuoteIds.filter((id) => id !== quoteId)
      : [...favoriteQuoteIds, quoteId];

    setFavoriteQuoteIds(nextIds);

    if (authUser) {
      void toggleFavoriteQuote(
        authUser.uid,
        quoteId,
        chapterId,
        !isAlreadyFav
      ).catch((err) => {
        console.error(err);
      });
    } else {
      try {
        localStorage.setItem(GUEST_FAVORITE_QUOTES_KEY, JSON.stringify(nextIds));
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  const handleCompleteQuiz = (res: QuizOutcome) => {
    setOutcome(res);
    setScreen('result');
    if (authUser) {
      void saveQuizResult(authUser.uid, activeTest.id, res).catch((err) => {
        console.error(err);
      });
    }
  };

  const handleSelectPhotoUrl = (url: string, title: string, reuseId?: string) => {
    const nextId = reuseId || `edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    sessionMediaUrlsRef.current[nextId] = url;
    setEditorSessionId(nextId);
    setEditorMediaType('image');
    setEditorSourceUrl(url);
    setEditorFileName(title);
    setScreen('editor');
  };

  const handleSelectVideoUrl = (blobUrl: string, title: string, reuseId?: string) => {
    const nextId = reuseId || `edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    sessionMediaUrlsRef.current[nextId] = blobUrl;
    setEditorSessionId(nextId);
    setEditorMediaType('video');
    setEditorSourceUrl(blobUrl);
    setEditorFileName(title);
    setScreen('editor');
  };

  const handleSelectLocalFile = (file: File) => {
    if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file);
      handleSelectVideoUrl(url, file.name);
      return;
    }
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (typeof ev.target?.result === 'string') {
          handleSelectPhotoUrl(ev.target.result, file.name);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveEditHistory = (entry: Omit<EditHistoryItem, 'updatedMs'>) => {
    if (entry.sourceUrl) {
      sessionMediaUrlsRef.current[entry.id] = entry.sourceUrl;
    }
    const nextEntry: EditHistoryItem = {
      ...entry,
      updatedMs: Date.now(),
    };
    setEditHistory((prev) => {
      const filtered = prev.filter((item) => item.id !== entry.id);
      const updated = [nextEntry, ...filtered].slice(0, 20);
      if (!authUser) {
        persistGuestHistory(updated);
      }
      return updated;
    });
    if (authUser) {
      void saveEditHistoryItem(authUser.uid, entry).catch((err) => {
        console.error(err);
      });
    }
  };

  const handleOpenHistoryItem = (item: EditHistoryItem) => {
    const liveUrl = sessionMediaUrlsRef.current[item.id] || item.sourceUrl;
    if (item.mediaType === 'video') {
      if (liveUrl) {
        handleSelectVideoUrl(liveUrl, item.fileName, item.id);
      } else {
        setScreen('gallery');
      }
      return;
    }
    if (liveUrl) {
      handleSelectPhotoUrl(liveUrl, item.fileName, item.id);
    } else if (item.thumbnailUrl) {
      handleSelectPhotoUrl(item.thumbnailUrl, item.fileName, item.id);
    } else {
      setScreen('gallery');
    }
  };

  const handleDeleteHistoryItem = (historyId: string) => {
    setEditHistory((prev) => {
      const updated = prev.filter((item) => item.id !== historyId);
      if (!authUser) {
        persistGuestHistory(updated);
      }
      return updated;
    });
    if (authUser) {
      void deleteEditHistoryItem(authUser.uid, historyId).catch((err) => {
        console.error(err);
      });
    }
  };

  const handleSaveCustomPreset = async (preset: Omit<CustomLookPreset, 'createdMs'>) => {
    const nextItem: CustomLookPreset = {
      ...preset,
      createdMs: Date.now(),
    };
    setCustomPresets((prev) => {
      const updated = [nextItem, ...prev.filter((p) => p.id !== nextItem.id)].slice(0, 30);
      if (!authUser) {
        persistGuestCustomPresets(updated);
      }
      return updated;
    });
    if (authUser) {
      await saveCustomPreset(authUser.uid, preset);
    }
  };

  const handleDeleteCustomPreset = (presetId: string) => {
    setCustomPresets((prev) => {
      const updated = prev.filter((p) => p.id !== presetId);
      if (!authUser) {
        persistGuestCustomPresets(updated);
      }
      return updated;
    });
    if (authUser) {
      void deleteCustomPreset(authUser.uid, presetId).catch((err) => {
        console.error(err);
      });
    }
  };

  const latestQuizResult = outcome
    ? `${outcome.winner === 'A' ? 'Option A Wins!' : 'Option B Wins!'} · ${outcome.scoreA}-${outcome.scoreB}`
    : savedResults[0]
      ? `${savedResults[0].winner === 'A' ? 'Option A' : savedResults[0].winner === 'B' ? 'Option B' : 'Twin Tie'} · ${savedResults[0].scoreA}-${savedResults[0].scoreB}`
      : '98% Twin Match';

  if (showSplashIntro) {
    return (
      <SplashIntroScreen
        durationMs={10000}
        onComplete={() => setShowSplashIntro(false)}
      />
    );
  }

  // Show the Sign In / Log In screen only when explicitly opened by the user
  if (showAuth && !authUser) {
    return (
      <div className="min-h-screen w-full bg-[#F5F2FB] text-slate-900">
        <AuthScreen
          onGoogleSignIn={handleGoogleSignIn}
          onFacebookSignIn={handleFacebookSignIn}
          onPhoneVerified={handlePhoneVerified}
          onContinueAsGuest={(customGender) => {
            if (customGender) {
              setGuestGender(customGender);
              try {
                localStorage.setItem(GUEST_GENDER_KEY, customGender);
              } catch {
                // Ignore storage quota errors
              }
            }
            setShowAuth(false);
            setScreen('home');
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen w-full flex flex-col ${
        screen === 'home' || screen === 'profile'
          ? 'bg-[#F5F2FB] text-slate-900'
          : 'bg-gradient-to-br from-[#F472B6] via-[#C084FC] to-[#7C3AED] text-slate-900'
      }`}
    >
      <main className="flex-1 w-full">
        {screen === 'home' && (
          <HomeScreen
            onStartQuiz={handleStartQuiz}
            onOpenGallery={() => setScreen('gallery')}
            onOpenProfile={() => setScreen('profile')}
            authUser={authUser}
            userProfile={userProfile}
            guestPhotoUrl={guestPhotoUrl}
            guestGender={guestGender}
            savedResults={savedResults}
            editHistory={editHistory}
            onOpenHistoryItem={handleOpenHistoryItem}
            onDeleteHistoryItem={handleDeleteHistoryItem}
            onSignOut={handleSignOut}
            onOpenAuth={() => setShowAuth(true)}
          />
        )}

        {screen === 'quiz' && (
          <QuizScreen
            key={`${activeTest.id}-${quizKey}`}
            test={activeTest}
            onBack={() => setScreen('home')}
            onComplete={handleCompleteQuiz}
          />
        )}

        {screen === 'result' && outcome && (
          <ResultScreen
            outcome={outcome}
            onPlayAgain={() => handleStartQuiz(activeTest)}
            onGoHome={() => setScreen('home')}
            onOpenCollage={() => setScreen('collage')}
          />
        )}

        {screen === 'bestie-book' && (
          <BestieBookScreen
            favoriteQuoteIds={favoriteQuoteIds}
            onToggleFavorite={handleToggleFavoriteQuote}
            onBackHome={() => setScreen('home')}
          />
        )}

        {screen === 'gallery' && (
          <GalleryScreen
            onBack={() => setScreen('home')}
            onSelectLocalFile={handleSelectLocalFile}
            onOpenCollage={() => setScreen('collage')}
          />
        )}

        {screen === 'editor' && (
          <EditingScreen
            mediaType={editorMediaType}
            sourceUrl={editorSourceUrl}
            fileName={editorFileName}
            historySessionId={editorSessionId}
            onSaveHistory={handleSaveEditHistory}
            customPresets={customPresets}
            onSaveCustomPreset={handleSaveCustomPreset}
            onDeleteCustomPreset={handleDeleteCustomPreset}
            onBack={() => setScreen('gallery')}
          />
        )}

        {screen === 'collage' && (
          <TwinCollageScreen
            onBack={() => setScreen('gallery')}
            defaultScoreText={latestQuizResult}
          />
        )}

        {screen === 'profile' && (
          <ProfileScreen
            authUser={authUser}
            userProfile={userProfile}
            guestPhotoUrl={guestPhotoUrl}
            guestGender={guestGender}
            savedResults={savedResults}
            onSaveProfileInfo={handleSaveProfileInfo}
            onSignOut={handleSignOut}
            onOpenAuth={() => setShowAuth(true)}
          />
        )}
      </main>

      {/* Fixed Bottom Tab Bar (hidden when inside the editor or collage maker) */}
      {screen !== 'editor' && screen !== 'collage' && (
        <nav
          aria-label="Primary navigation"
          className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none"
        >
          <div className="max-w-lg mx-auto bg-white/95 backdrop-blur-md border-t border-purple-100 rounded-t-3xl shadow-[0_-6px_24px_rgba(91,33,182,0.08)] grid grid-cols-4 h-16 pointer-events-auto">
            {[
              { id: 'home', label: 'Home', icon: Home, active: screen === 'home' },
              {
                id: 'quiz',
                label: 'Tests',
                icon: Trophy,
                active: screen === 'quiz' || screen === 'result',
              },
              { id: 'editor', label: 'Create', icon: SlidersHorizontal, active: false },
              { id: 'profile', label: 'My Profile', icon: UserIcon, active: screen === 'profile' },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'quiz') {
                      handleStartQuiz(activeTest);
                    } else {
                      setScreen(tab.id as AppScreen);
                    }
                  }}
                  className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    tab.active ? 'text-[#7E3AF2]' : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-bold tracking-tight whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
      <OfflineIndicator />
    </div>
  );
}
