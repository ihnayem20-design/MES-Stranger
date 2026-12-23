import { useEffect, useRef, useState } from 'react';

const AD_WIDTH = 728;
const AD_HEIGHT = 90;

interface SponsoredLeaderboardProps {
  className?: string;
}

type AdStatus = 'loading' | 'filled' | 'empty';

/**
 * Responsive 728x90 leaderboard banner loading `/ad-leaderboard.html` inside a
 * strictly sandboxed iframe (no `allow-same-origin` or `allow-top-navigation`).
 * Scales down smoothly via ResizeObserver on phones/tablets and cleanly
 * collapses visual chrome when no creative loads.
 */
export function SponsoredLeaderboard({ className = '' }: SponsoredLeaderboardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [scale, setScale] = useState(1);
  const [status, setStatus] = useState<AdStatus>('loading');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const available = el.clientWidth;
      if (available <= 0) return;
      setScale(Math.min(1, available / AD_WIDTH));
    };

    updateScale();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateScale);
      return () => window.removeEventListener('resize', updateScale);
    }

    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { type?: unknown; slot?: unknown; filled?: unknown } | null;
      if (!data || data.type !== 'vk-ad-status' || data.slot !== 'leaderboard') return;
      if (typeof data.filled === 'boolean') {
        setStatus(data.filled ? 'filled' : 'empty');
      }
    };

    window.addEventListener('message', handleMessage);
    const fallbackTimer = window.setTimeout(() => {
      setStatus((prev) => (prev === 'loading' ? 'empty' : prev));
    }, 6000);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  const scaledHeight = Math.max(44, Math.round(AD_HEIGHT * scale));
  const isCollapsed = status === 'empty';

  return (
    <div
      className={`mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 overflow-hidden transition-all duration-300 ${
        isCollapsed ? 'max-h-0 pt-0 pb-0 opacity-0' : 'pt-10 pb-2 opacity-100'
      } ${className}`}
    >
      <div
        className={`mx-auto max-w-[772px] rounded-2xl transition-all duration-300 ${
          isCollapsed
            ? 'border-0 px-0 py-0 shadow-none bg-transparent'
            : 'border border-[var(--vk-border)]/80 bg-[var(--vk-card)]/85 px-3 py-3 sm:px-5 sm:py-3.5 shadow-sm'
        }`}
      >
        {!isCollapsed && (
          <div className="flex items-center justify-between mb-1.5 px-0.5">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--vk-muted)]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[var(--vk-primary)] opacity-80"
                aria-hidden="true"
              />
              Sponsored
            </span>
            <span className="text-[10px] font-mono-num text-[var(--vk-muted)]/70">Ad</span>
          </div>
        )}

        <div ref={containerRef} className="w-full flex justify-center">
          <div
            className={`relative overflow-hidden rounded-xl transition-all duration-300 flex items-center justify-center ${
              isCollapsed
                ? 'border-0 bg-transparent pointer-events-none'
                : 'border border-[var(--vk-border)]/70 bg-[var(--vk-bg-elevated)]/70'
            }`}
            style={{
              width: Math.round(AD_WIDTH * scale),
              height: isCollapsed ? 0 : scaledHeight,
            }}
          >
            {status === 'loading' && (
              <div
                aria-hidden="true"
                className="pointer-events-none select-none flex items-center justify-center px-4 text-center"
              >
                <span className="text-[11px] font-medium tracking-wide text-[var(--vk-muted)]/60">
                  Sponsored
                </span>
              </div>
            )}

            <iframe
              ref={iframeRef}
              title="Sponsored leaderboard advertisement"
              src="/ad-leaderboard.html"
              width={AD_WIDTH}
              height={AD_HEIGHT}
              loading="eager"
              allow="autoplay; encrypted-media"
              referrerPolicy="strict-origin-when-cross-origin"
              scrolling="no"
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
              className="absolute top-0 left-0 z-10 border-0 block bg-transparent"
              style={{
                width: AD_WIDTH,
                height: AD_HEIGHT,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
