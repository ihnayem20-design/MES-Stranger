import { motion } from 'framer-motion';
import { Palette } from 'lucide-react';
import { ACCENT_THEMES, type AccentTheme } from '../types/veylora';

interface ColorThemePickerProps {
  accent: AccentTheme;
  onSelectAccent: (next: AccentTheme, origin: { x: number; y: number }) => void;
}

/**
 * Medium-size top color switcher allowing instant animated shifts across
 * Yellow, Light Blue (default), Light Green, and Red + Black themes.
 */
export function ColorThemePicker({ accent, onSelectAccent }: ColorThemePickerProps) {
  return (
    <div
      role="group"
      aria-label="Website color theme"
      className="inline-flex items-center gap-2 sm:gap-2.5 rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/90 px-3 py-2 backdrop-blur-md shadow-md"
    >
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--vk-muted)] pr-1 border-r border-[var(--vk-border)]/80 shrink-0">
        <Palette className="h-3.5 w-3.5 text-[var(--vk-primary)]" />
        <span className="hidden sm:inline">Color</span>
      </span>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {ACCENT_THEMES.map((option) => {
          const isActive = accent === option.id;
          return (
            <button
              key={option.id}
              type="button"
              data-swatch="true"
              aria-pressed={isActive}
              aria-label={`${option.label} theme`}
              title={option.label}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                onSelectAccent(option.id, {
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                });
              }}
              className={`relative flex h-8 items-center gap-1.5 rounded-xl px-2 sm:px-2.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'text-[var(--vk-text)]'
                  : 'text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="vk-active-color-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl border border-[var(--vk-primary)] bg-[var(--vk-accent-soft)]"
                  style={{ boxShadow: `0 0 14px -4px ${option.ring}` }}
                />
              )}
              <span
                className="relative z-10 h-4 w-4 shrink-0 rounded-full border border-white/25 shadow-sm"
                style={{
                  backgroundColor: option.swatch,
                  boxShadow: isActive ? `0 0 10px 1px ${option.ring}` : undefined,
                }}
              />
              <span className="relative z-10 hidden sm:inline whitespace-nowrap">
                {option.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
