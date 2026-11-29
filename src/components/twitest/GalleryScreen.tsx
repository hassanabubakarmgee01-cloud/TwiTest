import React, { useRef } from 'react';
import { ArrowLeft, Film, Image as ImageIcon, LayoutGrid } from 'lucide-react';

interface GalleryScreenProps {
  onBack: () => void;
  onSelectLocalFile: (file: File) => void;
  onOpenCollage: () => void;
}

export const GalleryScreen: React.FC<GalleryScreenProps> = ({
  onBack,
  onSelectLocalFile,
  onOpenCollage,
}) => {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectLocalFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-28 space-y-6">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Top Bar */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
          Start Editing
        </h1>
      </div>

      {/* Direct Photos Side & Videos Side */}
      <div className="grid grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => photoInputRef.current?.click()}
          className="group min-h-[210px] sm:min-h-[240px] rounded-3xl bg-white/95 hover:bg-white p-6 flex flex-col items-center justify-center gap-4 shadow-xl transition-all hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer text-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pink-500 to-purple-600 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
            <ImageIcon className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <div className="text-base sm:text-lg font-extrabold text-slate-900">
              Photos
            </div>
            <div className="text-xs text-slate-500">
              Open a photo to edit
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => videoInputRef.current?.click()}
          className="group min-h-[210px] sm:min-h-[240px] rounded-3xl bg-white/95 hover:bg-white p-6 flex flex-col items-center justify-center gap-4 shadow-xl transition-all hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer text-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
            <Film className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <div className="text-base sm:text-lg font-extrabold text-slate-900">
              Videos
            </div>
            <div className="text-xs text-slate-500">
              Open a video to edit
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenCollage}
          className="col-span-2 group rounded-3xl bg-white/95 hover:bg-white p-5 sm:p-6 flex items-center gap-4 shadow-xl transition-all hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer text-left"
        >
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-purple-600 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform shrink-0">
            <LayoutGrid className="w-7 h-7" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <div className="text-base sm:text-lg font-extrabold text-slate-900">
              Twin Collage &amp; Frames
            </div>
            <div className="text-xs text-slate-500">
              Combine 2 photos side-by-side with twin score frames
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
