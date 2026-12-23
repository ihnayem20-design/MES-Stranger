import { useEffect, useRef, useState } from 'react';

interface SponsoredBannerProps {
  /** Compact mode fits smoothly inside the ended-chat card; default fits page sections. */
  variant?: 'card' | 'section';
  className?: string;
}

type AdStatus = 'loading' | 'filled' | 'empty';

/**
 * Isolated 300x250 banner slot loading `/ad-banner.html` inside a sandboxed
 * iframe (no `allow-same-origin` or `allow-top-navigation`).
 * Smoothly collapses visual chrome when no creative loads (e.g., ad blocker or
 * unapproved domain) while keeping the frame mounted so late-loading creatives
 * still appear automatically.
 */
export function SponsoredBanner({
  variant = 'section',
  className = '',
}: SponsoredBannerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [status, setStatus] = useState<AdStatus>('loading');

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { type?: unknown; slot?: unknown; filled?: unknown } | null;
      if (!data || data.type !== 'vk-ad-status' || data.slot !== 'banner') return;
      if (typeof data.filled === 'boolean') {
        setStatus(data.filled ? 'filled' : 'empty');
      }
    };

    window.addEventListener('message', handleMessage);
    // Fallback in case the iframe is blocked outright before its script can post.
    const fallbackTimer = window.setTimeout(() => {
      setStatus((prev) => (prev === 'loading' ? 'empty' : prev));
    }, 6000);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  const isCollapsed = status === 'empty';

  const frameContent = (
    <div className="flex flex-col items-center">
      {!isCollapsed && (
        <div className="w-full max-w-[300px] flex items-center justify-between mb-2 px-0.5">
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

      <div
        className={`relative w-[300px] max-w-full overflow-hidden rounded-2xl transition-all duration-300 flex items-center justify-center ${
          isCollapsed
            ? 'h-0 border-0 opacity-0 pointer-events-none'
            : 'h-[250px] border border-[var(--vk-border)]/80 bg-[var(--vk-bg-elevated)]/75 opacity-100'
        }`}
      >
        {status === 'loading' && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none flex items-center justify-center"
          >
            <span className="text-[11px] font-medium tracking-wide text-[var(--vk-muted)]/60">
              Sponsored
            </span>
          </div>
        )}

        <iframe
          ref={iframeRef}
          title="Sponsored advertisement"
          src="/ad-banner.html"
          width={300}
          height={250}
          loading="eager"
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          scrolling="no"
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
          className="absolute inset-0 z-10 border-0 w-[300px] h-[250px] block bg-transparent"
        />
      </div>
    </div>
  );

  if (variant === 'card') {
    return (
      <div
        className={`transition-all duration-300 flex justify-center overflow-hidden ${
          isCollapsed ? 'max-h-0 border-0 pt-0 opacity-0' : 'border-t border-[var(--vk-border)] pt-3.5 opacity-100'
        } ${className}`}
      >
        {frameContent}
      </div>
    );
  }

  return (
    <div
      className={`mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex justify-center overflow-hidden transition-all duration-300 ${
        isCollapsed ? 'max-h-0 pb-0 opacity-0' : 'pb-14 opacity-100'
      } ${className}`}
    >
      <div
        className={`rounded-3xl transition-all duration-300 ${
          isCollapsed
            ? 'border-0 p-0 shadow-none bg-transparent'
            : 'border border-[var(--vk-border)] bg-[var(--vk-card)]/90 p-4 sm:p-5 shadow-lg'
        }`}
      >
        {frameContent}
      </div>
    </div>
  );
}
