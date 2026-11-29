import React, { useMemo } from 'react';
import { HistogramData } from '../types/editor';

interface HistogramPanelProps {
  data: HistogramData;
}

function buildAreaPath(values: number[], maxCount: number, width: number, height: number): string {
  if (values.length === 0) return '';
  const stepX = width / (values.length - 1);
  let d = `M 0 ${height}`;
  for (let i = 0; i < values.length; i++) {
    const x = i * stepX;
    const norm = Math.min(1, values[i] / Math.max(1, maxCount));
    const y = height - norm * (height - 4);
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  d += ` L ${width} ${height} Z`;
  return d;
}

export const HistogramPanel: React.FC<HistogramPanelProps> = ({ data }) => {
  const width = 272;
  const height = 74;

  const paths = useMemo(() => {
    return {
      r: buildAreaPath(data.r, data.maxCount, width, height),
      g: buildAreaPath(data.g, data.maxCount, width, height),
      b: buildAreaPath(data.b, data.maxCount, width, height),
      luma: buildAreaPath(data.luma, data.maxCount, width, height),
    };
  }, [data]);

  return (
    <div className="px-4 pt-3.5 pb-3 border-b border-zinc-800/80">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-zinc-400">Histogram</span>
        <span className="text-[11px] font-mono-tabular text-zinc-500">RGB · Luma</span>
      </div>

      <div className="relative rounded-md bg-[#111113] border border-zinc-800/80 overflow-hidden h-[76px]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-full block"
          preserveAspectRatio="none"
          aria-label="Live RGB and luminance histogram"
        >
          {/* Quarter vertical tonal guide lines */}
          <line x1={width * 0.25} y1={0} x2={width * 0.25} y2={height} stroke="#27272A" strokeWidth="1" />
          <line x1={width * 0.5} y1={0} x2={width * 0.5} y2={height} stroke="#27272A" strokeWidth="1" />
          <line x1={width * 0.75} y1={0} x2={width * 0.75} y2={height} stroke="#27272A" strokeWidth="1" />

          <path d={paths.r} fill="rgba(239, 68, 68, 0.34)" />
          <path d={paths.g} fill="rgba(34, 197, 94, 0.34)" />
          <path d={paths.b} fill="rgba(59, 130, 246, 0.36)" />
          <path
            d={paths.luma}
            fill="rgba(244, 244, 245, 0.16)"
            stroke="rgba(244, 244, 245, 0.48)"
            strokeWidth="1"
          />
        </svg>
      </div>
    </div>
  );
};
