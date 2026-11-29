import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Crop,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Pencil,
  Phone,
  RotateCw,
  ShieldCheck,
  Trophy,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { CHARACTER_ASSETS } from '../../data/twitestData';
import { SavedQuizResult, UserProfileDoc } from '../../firebase';
import {
  getAccountSummary,
  inferGenderFromProfile,
  TwinGender,
} from '../../utils/accountDisplay';

export interface ProfileUpdatePayload {
  displayName?: string;
  photoURL?: string;
  gender?: TwinGender;
}

interface ProfileScreenProps {
  authUser: User | null;
  userProfile: UserProfileDoc | null;
  guestPhotoUrl: string | null;
  guestGender: TwinGender;
  savedResults: SavedQuizResult[];
  onSaveProfileInfo: (updates: ProfileUpdatePayload) => Promise<void>;
  onSignOut: () => void;
  onOpenAuth: () => void;
}

const MAX_AVATAR_BYTES = 38000;
const CROP_BOX_PX = 256;

interface CropTransform {
  zoom: number;
  panX: number;
  panY: number;
  rotation90: 0 | 90 | 180 | 270;
}

function clampCropPan(
  img: HTMLImageElement,
  panX: number,
  panY: number,
  zoom: number,
  rotation90: 0 | 90 | 180 | 270
): { panX: number; panY: number } {
  const rotW = rotation90 === 90 || rotation90 === 270 ? img.naturalHeight : img.naturalWidth;
  const rotH = rotation90 === 90 || rotation90 === 270 ? img.naturalWidth : img.naturalHeight;
  const minSide = Math.max(1, Math.min(rotW, rotH));
  const baseScale = CROP_BOX_PX / minSide;
  const dispW = rotW * baseScale * zoom;
  const dispH = rotH * baseScale * zoom;
  const maxPanX = Math.max(0, (dispW - CROP_BOX_PX) * 0.5);
  const maxPanY = Math.max(0, (dispH - CROP_BOX_PX) * 0.5);
  return {
    panX: Math.max(-maxPanX, Math.min(maxPanX, panX)),
    panY: Math.max(-maxPanY, Math.min(maxPanY, panY)),
  };
}

function drawCroppedAvatarCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  transform: CropTransform,
  outSize: number
): void {
  if (canvas.width !== outSize || canvas.height !== outSize) {
    canvas.width = outSize;
    canvas.height = outSize;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rotW =
    transform.rotation90 === 90 || transform.rotation90 === 270
      ? img.naturalHeight
      : img.naturalWidth;
  const rotH =
    transform.rotation90 === 90 || transform.rotation90 === 270
      ? img.naturalWidth
      : img.naturalHeight;
  const minSide = Math.max(1, Math.min(rotW, rotH));
  const totalScale = (outSize / minSide) * transform.zoom;
  const scaleFactor = outSize / CROP_BOX_PX;

  ctx.clearRect(0, 0, outSize, outSize);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(
    outSize / 2 + transform.panX * scaleFactor,
    outSize / 2 + transform.panY * scaleFactor
  );
  if (transform.rotation90 !== 0) {
    ctx.rotate((transform.rotation90 * Math.PI) / 180);
  }
  ctx.scale(totalScale, totalScale);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();
}

function compressCroppedAvatar(img: HTMLImageElement, transform: CropTransform): string {
  const size = 160;
  const canvas = document.createElement('canvas');
  drawCroppedAvatarCanvas(canvas, img, transform, size);

  for (const quality of [0.85, 0.72, 0.58, 0.44]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_AVATAR_BYTES) {
      return dataUrl;
    }
  }
  throw new Error('Please choose a simpler or smaller photo.');
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  authUser,
  userProfile,
  guestPhotoUrl,
  guestGender,
  savedResults,
  onSaveProfileInfo,
  onSignOut,
  onOpenAuth,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const account = getAccountSummary(authUser, userProfile);
  const resolvedGender: TwinGender = userProfile
    ? userProfile.gender ||
      inferGenderFromProfile(
        userProfile.displayName,
        userProfile.email,
        userProfile.photoURL
      )
    : guestGender;

  const genderCartoonSrc =
    resolvedGender === 'boy'
      ? CHARACTER_ASSETS.boyAvatar
      : CHARACTER_ASSETS.girlAvatar;

  const activeAvatar =
    userProfile?.photoURL || guestPhotoUrl || genderCartoonSrc;

  const [editOpen, setEditOpen] = useState(false);
  const [draftName, setDraftName] = useState(
    userProfile?.displayName || 'Guest Player'
  );
  const [draftGender, setDraftGender] = useState<TwinGender>(resolvedGender);
  const [draftPhoto, setDraftPhoto] = useState<string>(activeAvatar);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [savingChanges, setSavingChanges] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cropPreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const cropDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const [cropImage, setCropImage] = useState<HTMLImageElement | null>(null);
  const [cropObjectUrl, setCropObjectUrl] = useState<string | null>(null);
  const [cropTransform, setCropTransform] = useState<CropTransform>({
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation90: 0,
  });

  useEffect(() => {
    if (!editOpen) {
      setDraftName(userProfile?.displayName || 'Guest Player');
      setDraftGender(resolvedGender);
      setDraftPhoto(activeAvatar);
    }
  }, [editOpen, userProfile?.displayName, resolvedGender, activeAvatar]);

  useEffect(() => {
    return () => {
      if (cropObjectUrl) {
        URL.revokeObjectURL(cropObjectUrl);
      }
    };
  }, [cropObjectUrl]);

  useEffect(() => {
    if (cropImage && cropPreviewCanvasRef.current) {
      drawCroppedAvatarCanvas(
        cropPreviewCanvasRef.current,
        cropImage,
        cropTransform,
        CROP_BOX_PX
      );
    }
  }, [cropImage, cropTransform]);

  const avatarPresets = [
    {
      id: 'boy',
      label: 'Twin Boy',
      url: CHARACTER_ASSETS.boyAvatar,
    },
    {
      id: 'girl',
      label: 'Twin Girl',
      url: CHARACTER_ASSETS.girlAvatar,
    },
  ];

  const handleOpenEdit = () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!editOpen) {
      setDraftName(userProfile?.displayName || 'Guest Player');
      setDraftGender(resolvedGender);
      setDraftPhoto(activeAvatar);
    }
    setEditOpen((prev) => !prev);
  };

  const closeCropModal = () => {
    if (cropObjectUrl) {
      URL.revokeObjectURL(cropObjectUrl);
    }
    setCropObjectUrl(null);
    setCropImage(null);
    cropDragRef.current = null;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please select an image file (JPG, PNG, or WebP).');
      return;
    }

    setErrorMessage(null);
    setProcessingPhoto(true);
    const nextUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not read the selected image.'));
        el.src = nextUrl;
      });

      if (cropObjectUrl) {
        URL.revokeObjectURL(cropObjectUrl);
      }
      setCropObjectUrl(nextUrl);
      setCropImage(img);
      setCropTransform({ zoom: 1, panX: 0, panY: 0, rotation90: 0 });
    } catch (err) {
      URL.revokeObjectURL(nextUrl);
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not read selected photo.'
      );
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleConfirmCrop = () => {
    if (!cropImage) return;
    setErrorMessage(null);
    try {
      const compactUrl = compressCroppedAvatar(cropImage, cropTransform);
      setDraftPhoto(compactUrl);
      closeCropModal();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not crop selected photo.'
      );
    }
  };

  const handleDraftGenderSelect = (nextGender: TwinGender) => {
    setDraftGender(nextGender);
    if (
      draftPhoto === CHARACTER_ASSETS.boyAvatar ||
      draftPhoto === CHARACTER_ASSETS.girlAvatar
    ) {
      setDraftPhoto(
        nextGender === 'boy'
          ? CHARACTER_ASSETS.boyAvatar
          : CHARACTER_ASSETS.girlAvatar
      );
    }
  };

  const handleSaveEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingChanges || processingPhoto) return;

    const cleanedName = draftName.trim();
    if (userProfile && !cleanedName) {
      setErrorMessage('Please enter a display nickname.');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setSavingChanges(true);
    try {
      const updates: ProfileUpdatePayload = {
        gender: draftGender,
        photoURL: draftPhoto,
      };
      if (userProfile && cleanedName) {
        updates.displayName = cleanedName;
      }
      await onSaveProfileInfo(updates);
      setEditOpen(false);
      setStatusMessage('Profile info updated.');
    } catch {
      setErrorMessage('Could not save profile changes right now.');
    } finally {
      setSavingChanges(false);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto min-h-screen bg-white sm:shadow-2xl sm:shadow-purple-950/10 pb-24 flex flex-col">
      {/* Top Pink-to-Purple Gradient Profile Header */}
      <header className="bg-gradient-to-br from-[#FCA5D8] via-[#C084FC] to-[#7C3AED] px-5 pt-7 pb-14 text-white">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-white p-0.5 shadow-sm shrink-0 overflow-hidden">
              <img
                src={genderCartoonSrc}
                alt={
                  resolvedGender === 'boy'
                    ? 'Boy account cartoon'
                    : 'Girl account cartoon'
                }
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <h1 className="text-xl font-extrabold tracking-tight whitespace-nowrap shrink-0">
              My Profile
            </h1>
          </div>

          {authUser ? (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-4 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] px-4 py-2 rounded-full bg-white text-[#7E3AF2] hover:bg-purple-50 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
          )}
        </div>

        {/* Centered Read-Only Profile Avatar */}
        <div className="flex flex-col items-center text-center">
          <div className="w-24 h-24 rounded-full bg-white p-1 shadow-xl overflow-hidden">
            <img
              src={activeAvatar}
              alt="My TwiTest profile picture"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover rounded-full"
            />
          </div>

          <h2 className="mt-3 text-xl font-extrabold tracking-tight text-white">
            {userProfile ? userProfile.displayName : 'Guest Player'}
          </h2>
          <p className="mt-1 text-xs font-medium text-white/90">
            {account.providerLabel} ·{' '}
            <span className="font-mono-tabular">{account.maskedIdentifier}</span>
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-5 -mt-6 relative z-10 space-y-5 pb-4">
        {/* Edit Profile Info Bar (Single Entry Point for Any Profile Changes) */}
        <section className="rounded-3xl bg-white border border-purple-100 shadow-lg shadow-purple-950/5 overflow-hidden">
          <button
            type="button"
            onClick={handleOpenEdit}
            aria-expanded={editOpen}
            className="w-full min-h-[58px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-purple-50/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 text-white flex items-center justify-center shrink-0">
                <Pencil className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0">
                <div className="text-sm font-extrabold text-[#2E0F54] truncate">
                  Edit Profile Info
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {editOpen
                    ? 'Tap below to update photo, nickname, or gender'
                    : 'Change profile picture, display nickname & gender'}
                </div>
              </div>
            </div>
            <span className="min-h-[36px] px-3 py-1.5 rounded-full bg-purple-50 text-[#7E3AF2] text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
              {editOpen ? 'Close' : 'Edit'}
              {editOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {editOpen && (
            <form
              onSubmit={handleSaveEditSubmit}
              className="px-5 pb-5 pt-2 border-t border-purple-100 space-y-4"
            >
              {/* Upload / Twin Cartoon Picture Selector (Boy First, Girl Next) */}
              <div className="space-y-2.5">
                <span className="block text-xs font-bold text-slate-700">
                  Profile Picture
                </span>

                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-full border-2 border-purple-200 overflow-hidden shrink-0">
                    <img
                      src={draftPhoto}
                      alt="Selected profile preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={processingPhoto || savingChanges}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {processingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    Upload from Device
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>

                <div className="flex items-center gap-3 pt-1">
                  {avatarPresets.map((preset) => {
                    const isSelected = draftPhoto === preset.url;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={savingChanges}
                        onClick={() => setDraftPhoto(preset.url)}
                        className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-colors cursor-pointer min-w-[80px] min-h-[44px] ${
                          isSelected
                            ? 'border-purple-500 bg-purple-50/70'
                            : 'border-slate-100 hover:border-purple-200'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover"
                        />
                        <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Gender Selector (Boy First, Girl Next) */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-700">
                  Gender
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={savingChanges}
                    onClick={() => handleDraftGenderSelect('boy')}
                    className={`min-h-[46px] px-3 py-2 rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      draftGender === 'boy'
                        ? 'bg-sky-50 border-sky-400 text-sky-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <img
                      src={CHARACTER_ASSETS.boyAvatar}
                      alt="Boy cartoon"
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover"
                    />
                    Boy
                  </button>
                  <button
                    type="button"
                    disabled={savingChanges}
                    onClick={() => handleDraftGenderSelect('girl')}
                    className={`min-h-[46px] px-3 py-2 rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      draftGender === 'girl'
                        ? 'bg-pink-50 border-pink-400 text-pink-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <img
                      src={CHARACTER_ASSETS.girlAvatar}
                      alt="Girl cartoon"
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover"
                    />
                    Girl
                  </button>
                </div>
              </div>

              {/* Display Nickname (only editable here inside Edit Profile Info bar) */}
              {userProfile && (
                <label className="block space-y-1.5">
                  <span className="block text-xs font-bold text-slate-700">
                    Display Nickname
                  </span>
                  <input
                    type="text"
                    maxLength={60}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Enter your twin nickname"
                    className="w-full h-11 px-3.5 rounded-2xl bg-purple-50/70 border border-purple-100 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-purple-400"
                  />
                </label>
              )}

              {errorMessage && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {errorMessage}
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={savingChanges}
                  onClick={() => {
                    setEditOpen(false);
                    setErrorMessage(null);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingChanges || processingPhoto}
                  className="flex-1 min-h-[44px] px-5 py-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 hover:opacity-95 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {savingChanges ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    'Save Profile Info'
                  )}
                </button>
              </div>
            </form>
          )}

          {statusMessage && !editOpen && (
            <div className="px-5 pb-4">
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            </div>
          )}
        </section>

        {/* Twin Cartoons Display (Boy First, Girl Next) */}
        <section className="rounded-3xl bg-white border border-purple-100 shadow-sm p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#2E0F54]">
            Twin Characters
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`rounded-2xl p-3 border flex items-center gap-2.5 ${
                resolvedGender === 'boy'
                  ? 'border-sky-300 bg-sky-50/70'
                  : 'border-slate-100 bg-slate-50/50'
              }`}
            >
              <img
                src={CHARACTER_ASSETS.boyAvatar}
                alt="Twin Boy cartoon"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900 truncate">
                  Twin Boy
                </div>
                <div className="text-[11px] font-medium text-slate-500 truncate">
                  {resolvedGender === 'boy' ? 'Your character' : 'Option A'}
                </div>
              </div>
            </div>

            <div
              className={`rounded-2xl p-3 border flex items-center gap-2.5 ${
                resolvedGender === 'girl'
                  ? 'border-pink-300 bg-pink-50/70'
                  : 'border-slate-100 bg-slate-50/50'
              }`}
            >
              <img
                src={CHARACTER_ASSETS.girlAvatar}
                alt="Twin Girl cartoon"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900 truncate">
                  Twin Girl
                </div>
                <div className="text-[11px] font-medium text-slate-500 truncate">
                  {resolvedGender === 'girl' ? 'Your character' : 'Option B'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Read-Only Account & Sign-In Identity */}
        <section className="rounded-3xl bg-white border border-purple-100 shadow-sm p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#2E0F54]">
              Sign-In Details
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              Protected
            </span>
          </div>

          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-500">
                Display Nickname
              </span>
              <span className="text-xs font-extrabold text-slate-900 truncate max-w-[200px]">
                {userProfile ? userProfile.displayName : 'Guest Player'}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-500">
                Gender
              </span>
              <span className="text-xs font-extrabold text-slate-900">
                {resolvedGender === 'boy' ? 'Boy' : 'Girl'}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-500">
                Sign-In Method
              </span>
              <span className="text-xs font-extrabold text-slate-900">
                {account.providerLabel}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1.5">
                {account.provider === 'phone' ? (
                  <Phone className="w-3.5 h-3.5 text-purple-600" />
                ) : (
                  <Mail className="w-3.5 h-3.5 text-purple-600" />
                )}
                {account.identifierLabel}
              </span>
              <span className="text-xs font-bold text-slate-900 font-mono-tabular truncate max-w-[210px]">
                {account.maskedIdentifier}
              </span>
            </div>
          </div>
        </section>

        {/* Saved Quiz Results */}
        <section className="rounded-3xl bg-white border border-purple-100 shadow-sm p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#2E0F54] inline-flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-purple-600" />
              Recent Quiz Scores
            </h3>
            <span className="text-xs font-bold text-slate-500 font-mono-tabular">
              {savedResults.length} saved
            </span>
          </div>

          {!authUser ? (
            <div className="rounded-2xl bg-purple-50/70 p-4 text-center space-y-3">
              <p className="text-xs text-slate-600">
                Sign in with Google, your phone number, or Facebook to save your profile picture and quiz scores.
              </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[44px] px-5 py-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In / Create Account
              </button>
            </div>
          ) : savedResults.length === 0 ? (
            <p className="text-xs text-slate-500 rounded-2xl bg-purple-50/70 p-3.5">
              Play any 5-question twin quiz to record your scores here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {savedResults.slice(0, 5).map((r) => (
                <div
                  key={r.id}
                  className="py-2.5 flex items-center justify-between text-xs gap-2"
                >
                  <span className="font-bold text-slate-900 truncate">
                    {r.testTitle}
                  </span>
                  <span className="font-semibold text-purple-700 font-mono-tabular whitespace-nowrap shrink-0">
                    {r.winner === 'tie'
                      ? `Tie · ${r.scoreA}-${r.scoreB}`
                      : `Option ${r.winner} · ${r.scoreA}-${r.scoreB}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
      {/* Profile Picture Crop Modal */}
      {cropImage && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6"
          onClick={closeCropModal}
        >
          <div
            className="w-full sm:max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center">
                  <Crop className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Crop Profile Picture
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Drag to position and zoom before adding
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close cropper"
                onClick={closeCropModal}
                className="min-h-[38px] min-w-[38px] rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex justify-center">
              <div
                className="relative rounded-2xl overflow-hidden bg-slate-950 touch-none select-none cursor-grab active:cursor-grabbing shadow-inner"
                style={{ width: CROP_BOX_PX, height: CROP_BOX_PX }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  cropDragRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origPanX: cropTransform.panX,
                    origPanY: cropTransform.panY,
                  };
                }}
                onPointerMove={(e) => {
                  if (!cropDragRef.current || !cropImage) return;
                  const dx = e.clientX - cropDragRef.current.startX;
                  const dy = e.clientY - cropDragRef.current.startY;
                  const clamped = clampCropPan(
                    cropImage,
                    cropDragRef.current.origPanX + dx,
                    cropDragRef.current.origPanY + dy,
                    cropTransform.zoom,
                    cropTransform.rotation90
                  );
                  setCropTransform((prev) => ({
                    ...prev,
                    panX: clamped.panX,
                    panY: clamped.panY,
                  }));
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  cropDragRef.current = null;
                }}
                onPointerCancel={() => {
                  cropDragRef.current = null;
                }}
              >
                <canvas
                  ref={cropPreviewCanvasRef}
                  width={CROP_BOX_PX}
                  height={CROP_BOX_PX}
                  className="block w-full h-full pointer-events-none"
                />
                {/* Circular avatar guide mask */}
                <div className="absolute inset-0 rounded-full border-2 border-white/95 shadow-[0_0_0_9999px_rgba(15,23,42,0.52)] pointer-events-none" />
              </div>
            </div>

            {/* Zoom & Rotate Controls */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center gap-3">
                <ZoomIn className="w-4 h-4 text-purple-600 shrink-0" />
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={cropTransform.zoom}
                  aria-label="Zoom profile picture"
                  onChange={(e) => {
                    const nextZoom = Number(e.target.value);
                    setCropTransform((prev) => {
                      const clamped = clampCropPan(
                        cropImage,
                        prev.panX,
                        prev.panY,
                        nextZoom,
                        prev.rotation90
                      );
                      return {
                        ...prev,
                        zoom: nextZoom,
                        panX: clamped.panX,
                        panY: clamped.panY,
                      };
                    });
                  }}
                  className="twi-slider flex-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCropTransform((prev) => {
                      const nextRot = ((prev.rotation90 + 90) % 360) as 0 | 90 | 180 | 270;
                      const clamped = clampCropPan(
                        cropImage,
                        0,
                        0,
                        prev.zoom,
                        nextRot
                      );
                      return {
                        ...prev,
                        rotation90: nextRot,
                        panX: clamped.panX,
                        panY: clamped.panY,
                      };
                    });
                  }}
                  aria-label="Rotate 90 degrees"
                  className="min-h-[38px] px-3 rounded-full bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Rotate
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={closeCropModal}
                className="min-h-[44px] px-5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCrop}
                className="flex-1 min-h-[44px] px-5 py-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 hover:opacity-95 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Crop &amp; Add Photo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
