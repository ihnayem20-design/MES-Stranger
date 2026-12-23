import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, ChevronDown, ChevronLeft, Trash2 } from 'lucide-react';
import {
  deleteAllSavedChats,
  deleteSavedChat,
  formatDeletesIn,
  getSavesLeftToday,
  getSavesUsedToday,
  loadSavedChats,
  MAX_SAVES_PER_DAY,
  type SavedChatRecord,
} from '../utils/savedChats';

function HowSavingWorksDetails({ open }: { open: boolean }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="overflow-hidden"
        >
          <ul className="mt-2.5 space-y-2 rounded-2xl border border-[var(--vk-border)]/70 bg-[var(--vk-bg-elevated)]/70 p-3.5 text-xs leading-relaxed text-[var(--vk-muted)] list-disc pl-6">
            <li>
              The messages are copied into this browser&apos;s storage on this device. Nothing is
              sent to our server.
            </li>
            <li>
              Up to {MAX_SAVES_PER_DAY} saves a day. Each saved chat is deleted 72 hours after you
              save it, or when you delete it.
            </li>
            <li>
              Anyone who uses this phone and browser can read them. Clearing your browser data also
              deletes them.
            </li>
            <li>
              A saved chat is only a copy to read—it cannot reconnect you to the stranger.
            </li>
          </ul>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface SaveChatConfirmModalProps {
  open: boolean;
  savesLeftToday: number;
  alreadySaved: boolean;
  onConfirmSave: () => void;
  onClose: () => void;
}

export function SaveChatConfirmModal({
  open,
  savesLeftToday,
  alreadySaved,
  onConfirmSave,
  onClose,
}: SaveChatConfirmModalProps) {
  const [showDetails, setShowDetails] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const canSave = alreadySaved || savesLeftToday > 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vk-save-chat-title"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)] p-5 sm:p-6 shadow-2xl text-[var(--vk-text)]"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--vk-border)] sm:hidden" />

            <h2
              id="vk-save-chat-title"
              className="font-display text-xl font-bold tracking-tight"
            >
              Save this chat?
            </h2>

            <div className="mt-3 space-y-3 text-sm leading-relaxed text-[var(--vk-muted)]">
              <p>
                It is saved only on this phone, never on our server, and deleted by itself after{' '}
                <strong className="text-[var(--vk-text)]">72 hours</strong>. The stranger is not
                told.
              </p>
              <p>
                A saved chat is only a copy to read. It cannot reconnect you to this stranger.
              </p>
              <p>
                Careful: clearing your browser data, a private tab, another browser or another
                phone means the saved chat is gone. We cannot bring it back.
              </p>
              <p className="text-xs font-semibold text-[var(--vk-text)] font-mono-num">
                {alreadySaved
                  ? 'This chat is already saved on this device.'
                  : `${savesLeftToday} of ${MAX_SAVES_PER_DAY} saves left today.`}
              </p>
            </div>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vk-primary)] hover:underline"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showDetails ? 'rotate-180' : ''}`}
                />
                <span>How saving works</span>
              </button>
              <HowSavingWorksDetails open={showDetails} />
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={!canSave}
                onClick={onConfirmSave}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--vk-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--vk-on-primary)] transition-all hover:bg-[var(--vk-primary-hover)] disabled:opacity-50 vk-glow-button"
              >
                <Bookmark className="h-4 w-4" />
                <span>{alreadySaved ? 'View saved chats' : 'Save chat'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[44px] rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--vk-text)] hover:border-[var(--vk-primary)]/40 transition-colors"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface SavedChatsDrawerModalProps {
  open: boolean;
  onClose: () => void;
  onChangeCount?: (count: number) => void;
}

export function SavedChatsDrawerModal({
  open,
  onClose,
  onChangeCount,
}: SavedChatsDrawerModalProps) {
  const [chats, setChats] = useState<SavedChatRecord[]>([]);
  const [usedToday, setUsedToday] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  useEffect(() => {
    if (!open) return;
    const loaded = loadSavedChats();
    setChats(loaded);
    setUsedToday(getSavesUsedToday());
    setSelectedId(null);
    setConfirmDeleteAll(false);
    setShowHowItWorks(false);
    onChangeCount?.(loaded.length);
  }, [open, onChangeCount]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedId) setSelectedId(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, selectedId, onClose]);

  const activeChat = selectedId ? chats.find((c) => c.id === selectedId) ?? null : null;

  const handleDeleteOne = (id: string) => {
    const next = deleteSavedChat(id);
    setChats(next);
    setSelectedId(null);
    onChangeCount?.(next.length);
  };

  const handleDeleteAll = () => {
    deleteAllSavedChats();
    setChats([]);
    setSelectedId(null);
    setConfirmDeleteAll(false);
    onChangeCount?.(0);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vk-saved-chats-title"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)] p-4 sm:p-5 shadow-2xl text-[var(--vk-text)]"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--vk-border)] sm:hidden shrink-0" />

            {/* Top bar */}
            <div className="flex items-center justify-between gap-2 pb-3 shrink-0">
              <h2
                id="vk-saved-chats-title"
                className="font-display text-base sm:text-lg font-bold tracking-tight"
              >
                Saved chats
              </h2>
              <span className="text-xs font-medium text-[var(--vk-muted)] font-mono-num">
                {usedToday} of {MAX_SAVES_PER_DAY} today
              </span>
            </div>

            {activeChat ? (
              <div className="flex-1 min-h-0 flex flex-col gap-3">
                {/* Back & title */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50 transition-colors"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Back</span>
                  </button>
                  <span className="font-display text-sm sm:text-base font-semibold truncate">
                    {activeChat.title}
                  </span>
                </div>

                {/* Message bubble viewer */}
                <div className="flex-1 min-h-[220px] max-h-[42dvh] overflow-y-auto rounded-2xl border border-[var(--vk-border)]/80 bg-[var(--vk-bg)]/90 p-3.5 space-y-2 vk-dotted-canvas">
                  {activeChat.messages.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--vk-muted)]">
                      No messages in this saved chat.
                    </p>
                  ) : (
                    activeChat.messages.map((msg) => {
                      const isMe = msg.sender === 'me';
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-snug break-words whitespace-pre-wrap ${
                              isMe
                                ? 'bg-[var(--vk-primary)] text-[var(--vk-on-primary)] rounded-br-md font-medium shadow-sm'
                                : 'bg-[var(--vk-bubble-in)] text-[var(--vk-bubble-in-text)] border border-[var(--vk-border)]/80 rounded-bl-md'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Delete button */}
                <div className="flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDeleteOne(activeChat.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5">
                {chats.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--vk-border)]/80 bg-[var(--vk-bg-elevated)]/60 p-7 text-center">
                    <Bookmark className="mx-auto h-6 w-6 text-[var(--vk-muted)] mb-2" />
                    <p className="text-sm font-semibold text-[var(--vk-text)]">
                      No saved chats yet
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--vk-muted)]">
                      When a chat ends, tap &ldquo;Save chat on this phone&rdquo; to keep a copy
                      here for 72 hours.
                    </p>
                  </div>
                ) : (
                  chats.map((chat) => (
                    <button
                      key={chat.id}
                      type="button"
                      onClick={() => setSelectedId(chat.id)}
                      className="w-full text-left rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)]/85 px-4 py-3.5 hover:border-[var(--vk-primary)]/55 transition-colors"
                    >
                      <p className="font-display text-sm sm:text-[15px] font-semibold text-[var(--vk-text)]">
                        {chat.title}
                      </p>
                      <p className="mt-1 text-xs text-[var(--vk-muted)] font-mono-num">
                        {chat.messages.length}{' '}
                        {chat.messages.length === 1 ? 'message' : 'messages'} ·{' '}
                        {formatDeletesIn(chat.expiresAt)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Footer disclaimer matching screenshots */}
            <div className="mt-3.5 pt-3 border-t border-[var(--vk-border)]/60 shrink-0">
              <p className="text-[11px] leading-relaxed text-center text-[var(--vk-muted)]">
                Saved only on this phone, never on our server. Each one is deleted 72 hours after
                you save it. Clearing your browser data deletes them too, and we cannot bring them
                back. A saved chat cannot reconnect you to the stranger.{' '}
                <button
                  type="button"
                  onClick={() => setShowHowItWorks((prev) => !prev)}
                  className="text-[var(--vk-primary)] underline underline-offset-2 hover:opacity-85"
                >
                  How saving works
                </button>
                {chats.length > 0 && (
                  <>
                    {' · '}
                    {confirmDeleteAll ? (
                      <button
                        type="button"
                        onClick={handleDeleteAll}
                        className="font-semibold text-rose-400 underline underline-offset-2"
                      >
                        Confirm delete all
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAll(true)}
                        className="text-rose-400 underline underline-offset-2 hover:text-rose-300"
                      >
                        Delete all
                      </button>
                    )}
                  </>
                )}
              </p>

              <HowSavingWorksDetails open={showHowItWorks} />

              <button
                type="button"
                onClick={onClose}
                className="mt-3 w-full min-h-[44px] rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--vk-text)] hover:border-[var(--vk-primary)]/45 transition-colors"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
