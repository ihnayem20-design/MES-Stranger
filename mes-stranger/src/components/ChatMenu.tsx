import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  Bell,
  Flag,
  Home,
  Moon,
  MoreVertical,
  Shield,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { SettingsTab } from './Modals';

interface ChatMenuProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  canModeratePartner: boolean;
  isDark: boolean;
  soundEnabled: boolean;
  onBackHome: () => void;
  onReport: () => void;
  onBlock: () => void;
  onToggleSound: () => void;
  onToggleTheme: () => void;
  onOpenSettings: (tab: SettingsTab) => void;
}

export function ChatMenu({
  open,
  onToggle,
  onClose,
  canModeratePartner,
  isDark,
  soundEnabled,
  onBackHome,
  onReport,
  onBlock,
  onToggleSound,
  onToggleTheme,
  onOpenSettings,
}: ChatMenuProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, onClose]);

  const itemClass =
    'w-full flex items-center gap-3 px-3.5 py-2.5 text-left text-sm rounded-lg transition-colors whitespace-nowrap hover:bg-[var(--vk-accent-soft)]';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label="Open conversation menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-10 w-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--vk-text)] hover:bg-[var(--vk-accent-soft)] transition-colors"
      >
        <MoreVertical className="h-5 w-5" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.94, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 mt-2 w-60 origin-top-right rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)] p-1.5 shadow-2xl z-40"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onBackHome();
              }}
              className={`${itemClass} text-[var(--vk-text)]`}
            >
              <Home className="h-4 w-4 text-[var(--vk-primary)]" />
              Back to Home
            </button>

            <div className="my-1 border-t border-[var(--vk-border)]" />

            <button
              type="button"
              role="menuitem"
              disabled={!canModeratePartner}
              onClick={() => {
                onClose();
                onReport();
              }}
              className={`${itemClass} ${
                canModeratePartner
                  ? 'text-[var(--vk-text)]'
                  : 'text-[var(--vk-muted)] opacity-45 cursor-not-allowed'
              }`}
            >
              <Flag className="h-4 w-4 text-amber-400" />
              Report
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={!canModeratePartner}
              onClick={() => {
                onClose();
                onBlock();
              }}
              className={`${itemClass} ${
                canModeratePartner
                  ? 'text-red-400 hover:bg-red-500/10'
                  : 'text-[var(--vk-muted)] opacity-45 cursor-not-allowed'
              }`}
            >
              <Ban className="h-4 w-4" />
              Block
            </button>

            <div className="my-1 border-t border-[var(--vk-border)]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleSound();
                onClose();
              }}
              className={`${itemClass} text-[var(--vk-text)]`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[var(--vk-primary)]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[var(--vk-muted)]" />
              )}
              <span>Sound: {soundEnabled ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleTheme();
                onClose();
              }}
              className={`${itemClass} text-[var(--vk-text)]`}
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-[var(--vk-primary)]" />
              ) : (
                <Moon className="h-4 w-4 text-[var(--vk-primary)]" />
              )}
              <span>{isDark ? 'Light Theme' : 'Dark Theme'}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onOpenSettings('notifications');
              }}
              className={`${itemClass} text-[var(--vk-text)]`}
            >
              <Bell className="h-4 w-4 text-[var(--vk-muted)]" />
              Notification settings
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onOpenSettings('privacy');
              }}
              className={`${itemClass} text-[var(--vk-text)]`}
            >
              <Shield className="h-4 w-4 text-[var(--vk-muted)]" />
              Privacy settings
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
