import { useState } from 'react';
import { Frame } from 'lucide-react';

interface ArtworkFrameProps {
  src: string;
  alt: string;
  mode?: 'print' | 'wall';
  frameStyle?: 'walnut' | 'oak' | 'charcoal';
  className?: string;
}

export function ArtworkFrame({
  src,
  alt,
  mode = 'print',
  frameStyle = 'walnut',
  className = '',
}: ArtworkFrameProps) {
  const [failed, setFailed] = useState(false);

  const frameBorderColor =
    frameStyle === 'oak'
      ? '#B88A55'
      : frameStyle === 'charcoal'
        ? '#29251F'
        : '#4B3224';

  const artworkContent = failed || !src ? (
    <div
      className="w-full h-full flex flex-col items-center justify-center p-6 text-center select-none"
      style={{
        background:
          'linear-gradient(145deg, var(--rr-ivory-soft) 0%, var(--rr-ivory) 65%, rgba(184,138,85,0.18) 100%)',
      }}
    >
      <Frame className="w-8 h-8 mb-3 opacity-45" />
      <p className="font-editorial text-lg font-medium leading-snug max-w-[18ch]">{alt}</p>
      <span className="mt-2 text-[11px] tracking-widest uppercase opacity-55">Archival Edition</span>
    </div>
  ) : (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300"
    />
  );

  if (mode === 'wall') {
    return (
      <div
        className={`relative w-full aspect-[3/4] overflow-hidden flex items-center justify-center p-8 sm:p-12 ${className}`}
        style={{
          background:
            'radial-gradient(circle at 25% 20%, #FBF7EF 0%, #EAE0CD 58%, #DCD0BA 100%)',
        }}
      >
        {/* Subtle architectural wall baseboard & window shadow */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(125deg, rgba(255,255,255,0.28) 0%, transparent 45%, rgba(41,37,31,0.12) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute bottom-0 inset-x-0 h-10 border-t border-[var(--rr-charcoal)]/10 bg-[#DFD2BA]/70"
        />

        {/* Framed print hanging on gallery wall */}
        <div
          className="relative w-[68%] aspect-[3/4] p-3.5 sm:p-5 bg-[#FAF6EE] transition-all duration-300"
          style={{
            border: `10px solid ${frameBorderColor}`,
            boxShadow:
              '0 24px 44px -14px rgba(41, 37, 31, 0.38), 0 8px 16px -6px rgba(41, 37, 31, 0.22), inset 0 1px 3px rgba(0,0,0,0.2)',
          }}
        >
          <div className="w-full h-full overflow-hidden border border-[var(--rr-charcoal)]/10">
            {artworkContent}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full aspect-[3/4] overflow-hidden bg-[var(--rr-ivory-soft)] ${className}`}
    >
      {artworkContent}
    </div>
  );
}
