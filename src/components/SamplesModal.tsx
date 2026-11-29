import React, { useState } from 'react';
import { Film, Upload, X } from 'lucide-react';
import { SAMPLE_PHOTOS } from '../data/presets';
import { generateSampleVideoClip } from '../engine/imagePipeline';
import { SamplePhoto } from '../types/editor';

interface SamplesModalProps {
  isOpen: boolean;
  activeSampleUrl: string;
  onClose: () => void;
  onSelectSample: (sample: SamplePhoto) => void;
  onSelectSampleVideo: (blobUrl: string, title: string) => void;
  onTriggerUpload: () => void;
}

export const SamplesModal: React.FC<SamplesModalProps> = ({
  isOpen,
  activeSampleUrl,
  onClose,
  onSelectSample,
  onSelectSampleVideo,
  onTriggerUpload,
}) => {
  const [isGeneratingClip, setIsGeneratingClip] = useState(false);

  if (!isOpen) return null;

  const handleLoadSampleVideo = async () => {
    if (isGeneratingClip) return;
    setIsGeneratingClip(true);
    try {
      const clipUrl = await generateSampleVideoClip(SAMPLE_PHOTOS[1].url);
      onSelectSampleVideo(clipUrl, 'alpine-cinematic-pan.webm');
      onClose();
    } finally {
      setIsGeneratingClip(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="samples-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#18181B] border border-zinc-800 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 shrink-0">
          <div>
            <h2 id="samples-modal-title" className="text-base font-semibold text-zinc-100">
              Studio Media Library
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Choose a sample photograph, generate a demo video clip, or open your own media file.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onTriggerUpload();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-zinc-950 bg-[#E5A93B] hover:bg-[#EEB64D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Open Photo or Video
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close library"
              className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto kroma-scroll space-y-5">
          {/* Sample Video Clip Option */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-lg bg-[#111113] border border-zinc-800">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-10 rounded-md overflow-hidden bg-zinc-900 shrink-0 relative border border-zinc-800">
                <img
                  src={SAMPLE_PHOTOS[1].url}
                  alt="Alpine Cinematic Pan Video Sample"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                  <Film className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-zinc-100">
                  Alpine Cinematic Pan (Sample Video)
                </div>
                <div className="text-xs text-zinc-500 mt-0.5">
                  3.0s Motion Clip <span aria-hidden="true">·</span> 960 × 540 px{' '}
                  <span aria-hidden="true">·</span> Test smoothing, sharpening &amp; export
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLoadSampleVideo}
              disabled={isGeneratingClip}
              className="px-3.5 py-2 text-xs font-medium text-zinc-100 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isGeneratingClip ? 'Preparing Clip…' : 'Load Video Clip'}
            </button>
          </div>

          {/* Sample Photos Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {SAMPLE_PHOTOS.map((photo) => {
              const isActive = activeSampleUrl === photo.url;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => {
                    onSelectSample(photo);
                    onClose();
                  }}
                  className={`group text-left rounded-lg overflow-hidden border transition-all cursor-pointer bg-[#111113] ${
                    isActive
                      ? 'border-[#E5A93B] ring-1 ring-[#E5A93B]/40'
                      : 'border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-900">
                    <img
                      src={photo.url}
                      alt={photo.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-zinc-100">{photo.title}</div>
                      <div className="text-xs text-zinc-500 mt-0.5">
                        {photo.subject} <span aria-hidden="true">·</span> {photo.dimensions}
                      </div>
                    </div>
                    {isActive && (
                      <span className="text-xs font-medium text-[#E5A93B] shrink-0">Active</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
