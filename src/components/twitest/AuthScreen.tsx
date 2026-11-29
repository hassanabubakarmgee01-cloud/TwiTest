import React, { useEffect, useRef, useState } from 'react';
import { ConfirmationResult, RecaptchaVerifier, User } from 'firebase/auth';
import { ArrowRight, Loader2, Phone, Sparkles, UserCheck } from 'lucide-react';
import { CHARACTER_ASSETS } from '../../data/twitestData';
import { confirmPhoneOtpCode, sendPhoneOtpCode } from '../../firebase';
import { TwinGender } from '../../utils/accountDisplay';

interface AuthScreenProps {
  onGoogleSignIn: (customNickname?: string, customGender?: TwinGender) => Promise<void>;
  onFacebookSignIn: (customNickname?: string, customGender?: TwinGender) => Promise<void>;
  onPhoneVerified: (
    user: User,
    customNickname?: string,
    customGender?: TwinGender
  ) => Promise<void>;
  onContinueAsGuest: (customGender?: TwinGender) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onGoogleSignIn,
  onFacebookSignIn,
  onPhoneVerified,
  onContinueAsGuest,
}) => {
  const recaptchaBoxRef = useRef<HTMLDivElement>(null);
  const verifierRef = useRef<RecaptchaVerifier | null>(null);

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [nickname, setNickname] = useState('');
  const [signupGender, setSignupGender] = useState<TwinGender>('boy');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showPhoneForm, setShowPhoneForm] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);

  useEffect(() => {
    return () => {
      if (verifierRef.current) {
        verifierRef.current.clear();
        verifierRef.current = null;
      }
    };
  }, []);

  const formatAuthError = (err: unknown, providerLabel: string): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('popup-closed-by-user')) {
      return `${providerLabel} popup was closed before finishing. Please try again.`;
    }
    if (msg.includes('popup-blocked')) {
      return 'Popup was blocked by browser. Allow popups for this site or try Guest mode.';
    }
    if (msg.includes('operation-not-allowed')) {
      return `${providerLabel} sign-in needs to be enabled in Firebase Console → Authentication → Sign-in method.`;
    }
    if (msg.includes('invalid-phone-number')) {
      return 'Enter your phone number with country code (for example +1 555 123 4567).';
    }
    if (msg.includes('invalid-verification-code')) {
      return 'That verification code did not match. Please double-check and try again.';
    }
    return `Could not sign in with ${providerLabel} right now. Please try again.`;
  };

  const handleGoogleClick = async () => {
    if (isLoading) return;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      await onGoogleSignIn(
        mode === 'signup' ? nickname.trim() : undefined,
        mode === 'signup' ? signupGender : undefined
      );
    } catch (err) {
      setErrorMsg(formatAuthError(err, 'Google'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleFacebookClick = async () => {
    if (isLoading) return;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      await onFacebookSignIn(
        mode === 'signup' ? nickname.trim() : undefined,
        mode === 'signup' ? signupGender : undefined
      );
    } catch (err) {
      setErrorMsg(formatAuthError(err, 'Facebook'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || !recaptchaBoxRef.current) return;
    const cleaned = phoneInput.trim();
    if (!cleaned.startsWith('+') || cleaned.length < 8) {
      setErrorMsg('Include your country code, e.g. +1 555 123 4567.');
      return;
    }
    setErrorMsg(null);
    setIsLoading(true);
    try {
      if (verifierRef.current) {
        verifierRef.current.clear();
        verifierRef.current = null;
      }
      const { confirmation: conf, verifier } = await sendPhoneOtpCode(
        cleaned,
        recaptchaBoxRef.current
      );
      verifierRef.current = verifier;
      setConfirmation(conf);
    } catch (err) {
      setErrorMsg(formatAuthError(err, 'Phone Number'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || !confirmation) return;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const user = await confirmPhoneOtpCode(confirmation, otpCode.trim());
      await onPhoneVerified(
        user,
        mode === 'signup' ? nickname.trim() : undefined,
        mode === 'signup' ? signupGender : undefined
      );
    } catch (err) {
      setErrorMsg(formatAuthError(err, 'Phone Number'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto min-h-screen bg-white sm:shadow-2xl sm:shadow-purple-950/15 flex flex-col">
      {/* Top Pink-to-Purple Gradient Hero */}
      <header className="bg-gradient-to-br from-[#FCA5D8] via-[#C084FC] to-[#7C3AED] px-6 pt-10 pb-16 text-center text-white relative overflow-hidden">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-white/95 mb-4">
          <Sparkles className="w-4 h-4" />
          TwiTest Photo Edit &amp; Twin Fun
        </div>

        {/* Cartoon Characters Pair */}
        <div className="flex items-center justify-center gap-4 mb-4">
          <div className="w-20 h-20 rounded-full bg-white p-1 shadow-lg">
            <img
              src={CHARACTER_ASSETS.boyAvatar}
              alt="Option A Boy cartoon character in blue hoodie"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover rounded-full"
            />
          </div>
          <div className="w-20 h-20 rounded-full bg-white p-1 shadow-lg">
            <img
              src={CHARACTER_ASSETS.girlAvatar}
              alt="Option B Girl cartoon character in pink t-shirt"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover rounded-full"
            />
          </div>
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
          TwiTest
        </h1>
        <p className="text-xs sm:text-sm text-white/90 mt-1.5 max-w-xs mx-auto">
          Sign in to continue editing and enjoy fun moments with your twin.
        </p>
      </header>

      {/* Overlapping White Sign In / Sign Up Card */}
      <main className="flex-1 px-5 -mt-8 relative z-10 pb-8">
        <div className="rounded-3xl bg-white border border-purple-100 shadow-xl shadow-purple-950/10 p-6 space-y-5">
          {/* Login / Sign Up Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-purple-50">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] rounded-xl text-sm font-extrabold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-sm'
                  : 'text-purple-900 hover:bg-purple-100/70'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] rounded-xl text-sm font-extrabold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-sm'
                  : 'text-purple-900 hover:bg-purple-100/70'
              }`}
            >
              Sign Up
            </button>
          </div>

          <div className="space-y-1 text-center">
            <h2 className="text-xl font-extrabold text-[#2E0F54]">
              {mode === 'login' ? 'Welcome Back!' : 'Create Your Account'}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'login'
                ? 'Log in with your Google account, phone number, or Facebook.'
                : 'Pick a twin nickname and join with Google, phone number, or Facebook.'}
            </p>
          </div>

          {mode === 'signup' && (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">
                  Twin Nickname (Optional)
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g. Aminu or Twin Star"
                  className="w-full h-12 px-4 rounded-2xl bg-purple-50/70 border border-purple-100 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-purple-400"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-700">
                  Gender
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSignupGender('boy')}
                    className={`min-h-[48px] px-3 py-2 rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      signupGender === 'boy'
                        ? 'bg-sky-50 border-sky-400 text-sky-900 shadow-xs'
                        : 'bg-white border-purple-100 text-slate-600 hover:bg-purple-50/50'
                    }`}
                  >
                    <img
                      src={CHARACTER_ASSETS.boyAvatar}
                      alt="Boy cartoon"
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover"
                    />
                    Boy
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignupGender('girl')}
                    className={`min-h-[48px] px-3 py-2 rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      signupGender === 'girl'
                        ? 'bg-pink-50 border-pink-400 text-pink-900 shadow-xs'
                        : 'bg-white border-purple-100 text-slate-600 hover:bg-purple-50/50'
                    }`}
                  >
                    <img
                      src={CHARACTER_ASSETS.girlAvatar}
                      alt="Girl cartoon"
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover"
                    />
                    Girl
                  </button>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700 text-center">
              {errorMsg}
            </div>
          )}

          {/* Primary Google Sign-In CTA */}
          <button
            type="button"
            disabled={isLoading}
            onClick={handleGoogleClick}
            className="w-full min-h-[52px] px-5 py-3 rounded-full bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-500 hover:opacity-95 disabled:opacity-70 text-white font-extrabold text-sm shadow-lg shadow-purple-500/25 inline-flex items-center justify-center gap-2.5 transition-transform active:scale-[0.98] cursor-pointer"
          >
            {isLoading && !showPhoneForm ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Connecting…
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                  <path
                    fill="#FFFFFF"
                    d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.49-1.74 4.38-5.27 4.38-3.17 0-5.76-2.62-5.76-5.86s2.59-5.86 5.76-5.86c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.81 4.21 14.7 3.3 12.18 3.3 7.05 3.3 2.9 7.45 2.9 12.6s4.15 9.3 9.28 9.3c5.36 0 8.91-3.77 8.91-9.07 0-.61-.07-1.15-.14-1.73z"
                  />
                </svg>
                {mode === 'login' ? 'Log In with Google' : 'Sign Up with Google'}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {/* Phone Number & Facebook Sign-In Options */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setShowPhoneForm((v) => !v);
                setErrorMsg(null);
              }}
              className={`min-h-[46px] px-3 py-2.5 rounded-full border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                showPhoneForm
                  ? 'bg-purple-600 border-purple-600 text-white'
                  : 'bg-purple-50 hover:bg-purple-100 border-purple-100 text-purple-900'
              }`}
            >
              <Phone className="w-4 h-4 shrink-0" />
              Phone No.
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleFacebookClick}
              className="min-h-[46px] px-3 py-2.5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="currentColor" aria-hidden="true">
                <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94z" />
              </svg>
              Facebook
            </button>
          </div>

          {/* Inline Phone OTP Flow */}
          {showPhoneForm && (
            <div className="rounded-2xl bg-purple-50/70 border border-purple-100 p-4 space-y-3">
              {!confirmation ? (
                <form onSubmit={handleSendOtp} className="space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-slate-700">
                      Phone Number (with country code)
                    </span>
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="+234 800 000 0000"
                      className="w-full h-11 px-3.5 rounded-xl bg-white border border-purple-200 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-purple-400"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[42px] rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Send Verification Code
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-slate-700">
                      Enter 6-Digit SMS Code
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="123456"
                      className="w-full h-11 px-3.5 rounded-xl bg-white border border-purple-200 text-sm text-slate-900 tracking-widest text-center font-mono-tabular outline-none focus:ring-2 focus:ring-purple-400"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmation(null);
                        setOtpCode('');
                      }}
                      className="min-h-[42px] px-3 rounded-xl bg-white border border-purple-200 text-purple-900 text-xs font-bold cursor-pointer"
                    >
                      Change No.
                    </button>
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="flex-1 min-h-[42px] rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      Verify &amp; Enter App
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <div ref={recaptchaBoxRef} id="twitest-recaptcha-container" />

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-purple-100" />
            <span className="px-3 text-[11px] font-semibold text-slate-400">or</span>
            <div className="flex-1 border-t border-purple-100" />
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() =>
              onContinueAsGuest(mode === 'signup' ? signupGender : undefined)
            }
            className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-900 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <UserCheck className="w-4 h-4 text-purple-600" />
            Back to Home (Guest)
          </button>
        </div>
      </main>
    </div>
  );
};
