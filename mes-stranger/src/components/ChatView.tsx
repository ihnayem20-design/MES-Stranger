import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Copy,
  Link2,
  RefreshCw,
  Reply,
  Send,
  Shield,
  Smile,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  blockParticipant,
  createInviteRoom,
  endRoom,
  enterMatchmaking,
  joinInviteRoom,
  leaveMatchmakingQueue,
  markRoomRead,
  requestTalkAgain,
  sendChatMessage,
  setRoomTyping,
  submitSafetyReport,
  toggleMessageReaction,
} from '../services/chatService';
import {
  MAX_MESSAGE_LENGTH,
  QUICK_EMOJIS,
  REACTION_EMOJIS,
  type ChatMessage,
  type ChatReplyRef,
  type ChatRoom,
  type MatchingPreferences,
  type NotificationPreferences,
  type ReportCategory,
  type SoundPreferences,
} from '../types/veylora';
import {
  checkSpamRateLimit,
  formatMessageTime,
  moderateMessage,
} from '../utils/moderation';
import {
  getSavesLeftToday,
  loadSavedChats,
  saveChatLocally,
} from '../utils/savedChats';
import { soundEngine } from '../utils/sound';
import { BrandLogo } from './BrandLogo';
import { ChatMenu } from './ChatMenu';
import { ReportModal, type SettingsTab } from './Modals';
import { SaveChatConfirmModal, SavedChatsDrawerModal } from './SavedChatsModal';
import { SponsoredBanner } from './SponsoredBanner';

type ChatPhase = 'matching' | 'waiting_invite' | 'active' | 'ended';

interface ChatViewProps {
  isDark: boolean;
  onToggleTheme: () => void;
  soundPrefs: SoundPreferences;
  onToggleSound: () => void;
  notificationPrefs: NotificationPreferences;
  prefs: MatchingPreferences;
  initialInviteRoomId: string | null;
  onConsumeInviteRoomId: () => void;
  onBackHome: () => void;
  onOpenSettings: (tab: SettingsTab) => void;
  piiGuard: boolean;
  showTypingSetting: boolean;
  shareInterestsSetting: boolean;
}

const REMATCH_WINDOW_SECONDS = 60;

export function ChatView({
  isDark,
  onToggleTheme,
  soundPrefs,
  onToggleSound,
  notificationPrefs,
  prefs,
  initialInviteRoomId,
  onConsumeInviteRoomId,
  onBackHome,
  onOpenSettings,
  piiGuard,
  showTypingSetting,
  shareInterestsSetting,
}: ChatViewProps) {
  const {
    user,
    activeUid,
    alias,
    blockedIds,
    liveCounts,
    addLocalBlockedUser,
    updatePresenceStatus,
  } = useAuth();

  const [phase, setPhase] = useState<ChatPhase>('matching');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [room, setRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [leaveArmed, setLeaveArmed] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [pendingPiiWarnings, setPendingPiiWarnings] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [matchCycle, setMatchCycle] = useState(0);

  // Single-tap reaction bar & reply quote states
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<ChatReplyRef | null>(null);

  // End-of-chat Talk Again countdown & saved transcript states
  const [endedAtMs, setEndedAtMs] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(REMATCH_WINDOW_SECONDS);
  const [rematchBusy, setRematchBusy] = useState(false);
  const [savedTranscript, setSavedTranscript] = useState(false);
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);
  const [savesLeftToday, setSavesLeftToday] = useState<number>(() => getSavesLeftToday());
  const [alreadySavedThisRoom, setAlreadySavedThisRoom] = useState(false);

  const sendHistoryRef = useRef<number[]>([]);
  const typingTimerRef = useRef<number | null>(null);
  const isTypingSentRef = useRef(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const lastMsgCountRef = useRef(0);
  const prevRoomStatusRef = useRef<string | null>(null);
  const inviteHandledRef = useRef(false);
  const emojiRef = useRef<HTMLDivElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const rematchJumpedRef = useRef<string | null>(null);

  const isParticipantA = Boolean(room && room.participantA === activeUid);
  const partnerUid = room
    ? isParticipantA
      ? room.participantB
      : room.participantA
    : null;
  const partnerAlias = room
    ? isParticipantA
      ? room.participantBAlias
      : room.participantAAlias
    : 'Stranger';
  const partnerTyping = room ? (isParticipantA ? room.typingB : room.typingA) : false;
  const partnerLastReadMs = room
    ? (isParticipantA ? room.lastReadB : room.lastReadA)?.toMillis() ?? 0
    : 0;

  const selfTalkAgain = Boolean(room && (isParticipantA ? room.talkAgainA : room.talkAgainB));
  const partnerTalkAgain = Boolean(room && (isParticipantA ? room.talkAgainB : room.talkAgainA));

  // Find latest outgoing message index to display crisp inline "Sent" / "Seen"
  let lastOutgoingIdx = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].senderId === activeUid) {
      lastOutgoingIdx = i;
      break;
    }
  }

  const showToast = useCallback(
    (msg: string) => {
      if (!notificationPrefs.inAppAlerts) return;
      setStatusNotice(msg);
      window.setTimeout(() => {
        setStatusNotice((prev) => (prev === msg ? null : prev));
      }, 3600);
    },
    [notificationPrefs.inAppAlerts],
  );

  // Close emoji popover on outside click
  useEffect(() => {
    if (!emojiOpen) return;
    const handler = (e: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) {
        setEmojiOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [emojiOpen]);

  // Close message reaction bar on outside click or Escape
  useEffect(() => {
    if (!selectedMsgId) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-msg-interactive="true"]')) return;
      setSelectedMsgId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedMsgId(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedMsgId]);

  // Reset leave-confirm ("Sure?") timer
  useEffect(() => {
    if (!leaveArmed) return;
    const id = window.setTimeout(() => setLeaveArmed(false), 4000);
    return () => window.clearTimeout(id);
  }, [leaveArmed]);

  // Tick 60-second Talk Again rematch countdown when conversation ends
  useEffect(() => {
    if (phase !== 'ended' || !endedAtMs) return;
    const updateTimer = () => {
      const elapsedSec = Math.floor((Date.now() - endedAtMs) / 1000);
      setSecondsLeft(Math.max(0, REMATCH_WINDOW_SECONDS - elapsedSec));
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [phase, endedAtMs]);

  // Auto-scroll chat feed when messages or typing state changes
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, partnerTyping, phase]);

  // Kick off live matchmaking or join invite room immediately (no login required)
  useEffect(() => {
    let cancelled = false;

    const startFlow = async () => {
      setErrorBanner(null);
      setMessages([]);
      setSelectedMsgId(null);
      setReplyTarget(null);
      setEndedAtMs(null);
      setSavedTranscript(false);
      setSecondsLeft(REMATCH_WINDOW_SECONDS);
      lastMsgCountRef.current = 0;

      if (initialInviteRoomId && !inviteHandledRef.current) {
        inviteHandledRef.current = true;
        onConsumeInviteRoomId();
        setPhase('matching');
        try {
          const result = await joinInviteRoom(initialInviteRoomId, activeUid, alias);
          if (cancelled) return;
          if (result.joined && result.room) {
            setRoomId(result.room.id);
            setRoom(result.room);
            setPhase(
              result.room.status === 'active'
                ? 'active'
                : result.room.status === 'waiting_invite'
                  ? 'waiting_invite'
                  : 'ended',
            );
            if (result.room.status === 'active') {
              soundEngine.play('matched', soundPrefs);
              void updatePresenceStatus('in_chat', result.room.community);
            }
            return;
          }
          setErrorBanner(result.reason || 'Could not join that invite link.');
        } catch {
          setErrorBanner('Unable to open that conversation link right now.');
        }
      }

      setPhase('matching');
      setRoom(null);
      setRoomId(null);
      void updatePresenceStatus('waiting', prefs.community);

      try {
        const res = await enterMatchmaking(
          activeUid,
          alias,
          prefs,
          blockedIds,
          shareInterestsSetting,
        );
        if (cancelled) return;
        if (res.matchedRoomId) {
          setRoomId(res.matchedRoomId);
          setPhase('active');
          soundEngine.play('matched', soundPrefs);
          void updatePresenceStatus('in_chat', prefs.community);
        }
      } catch (err) {
        if (cancelled) return;
        console.error('Matchmaking error:', err);
        setErrorBanner('Could not connect to matchmaking queue. Please try again.');
      }
    };

    void startFlow();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUid, matchCycle]);

  // Listen to own matchQueue entry while searching
  useEffect(() => {
    if (!activeUid || phase !== 'matching' || roomId) return;
    const queueRef = doc(db, 'matchQueue', activeUid);
    const unsub = onSnapshot(
      queueRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { status?: string; roomId?: string };
        if (data.status === 'matched' && data.roomId) {
          setRoomId(data.roomId);
          setPhase('active');
          soundEngine.play('matched', soundPrefs);
          showToast('Matched with someone new!');
          void updatePresenceStatus('in_chat', prefs.community);
        }
      },
      (error) => {
        console.warn('Queue listener error:', error);
      },
    );
    return unsub;
  }, [activeUid, phase, roomId, prefs.community, showToast, soundPrefs, updatePresenceStatus]);

  // Listen to active room document (including Talk Again rematch transitions)
  useEffect(() => {
    if (!roomId) return;
    const roomRef = doc(db, 'rooms', roomId);
    const unsub = onSnapshot(
      roomRef,
      (snap) => {
        if (!snap.exists()) {
          setErrorBanner('This conversation is no longer available.');
          setPhase('ended');
          return;
        }
        const loaded = { id: snap.id, ...(snap.data() as Omit<ChatRoom, 'id'>) };
        setRoom(loaded);

        const prevStatus = prevRoomStatusRef.current;
        prevRoomStatusRef.current = loaded.status;

        if (loaded.status === 'active') {
          setPhase('active');
          setEndedAtMs(null);
          if (prevStatus === 'waiting_invite') {
            soundEngine.play('matched', soundPrefs);
            showToast('Someone joined your invite link.');
            void updatePresenceStatus('in_chat', loaded.community);
          }
        } else if (loaded.status === 'waiting_invite') {
          setPhase('waiting_invite');
        } else if (loaded.status === 'ended') {
          setPhase('ended');
          setSelectedMsgId(null);
          setReplyTarget(null);
          setEndedAtMs((prev) => prev ?? (loaded.updatedAt?.toMillis() || Date.now()));
          if (prevStatus === 'active' || prevStatus === 'waiting_invite') {
            soundEngine.play('ended', soundPrefs);
            void updatePresenceStatus('online', loaded.community);
          }
          // Mutual Talk Again accepted: jump smoothly into the fresh rematch room!
          if (
            loaded.rematchRoomId &&
            rematchJumpedRef.current !== loaded.rematchRoomId &&
            loaded.endedReason !== 'blocked' &&
            loaded.endedReason !== 'reported'
          ) {
            rematchJumpedRef.current = loaded.rematchRoomId;
            prevRoomStatusRef.current = null;
            setRoomId(loaded.rematchRoomId);
            setMessages([]);
            setSavedTranscript(false);
            setEndedAtMs(null);
            lastMsgCountRef.current = 0;
            setPhase('active');
            soundEngine.play('matched', soundPrefs);
            showToast('Connected again!');
            void updatePresenceStatus('in_chat', loaded.community);
          }
        }
      },
      (error) => {
        console.warn('Room listener error:', error);
        setErrorBanner('Lost connection to this conversation.');
      },
    );
    return unsub;
  }, [roomId, showToast, soundPrefs, updatePresenceStatus]);

  // Listen to real-time messages subcollection
  useEffect(() => {
    if (!roomId || (phase !== 'active' && phase !== 'ended')) return;
    const msgsQuery = query(
      collection(db, 'rooms', roomId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150),
    );
    const unsub = onSnapshot(
      msgsQuery,
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<ChatMessage, 'id'>),
        }));
        setMessages(list);

        if (list.length > lastMsgCountRef.current) {
          const newest = list[list.length - 1];
          if (lastMsgCountRef.current > 0 && newest && newest.senderId !== activeUid) {
            soundEngine.play('incoming', soundPrefs);
            if (
              notificationPrefs.browserNotifications &&
              document.hidden &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification('MES Stranger', {
                  body: `${newest.senderAlias}: ${newest.text.slice(0, 80)}`,
                });
              } catch {
                // Ignore Notification errors in sandboxed iframes.
              }
            }
          }
          if (room && room.status === 'active') {
            void markRoomRead(roomId, room.participantA === activeUid);
          }
        }
        lastMsgCountRef.current = list.length;
      },
      (error) => {
        console.warn('Messages listener error:', error);
      },
    );
    return unsub;
  }, [activeUid, roomId, phase, room, soundPrefs, notificationPrefs.browserNotifications]);

  // Clean up queue entry when leaving chat view
  useEffect(() => {
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (activeUid) {
        void leaveMatchmakingQueue(activeUid);
      }
    };
  }, [activeUid]);

  const handleTypingChange = (value: string) => {
    setDraft(value);
    setPendingPiiWarnings([]);
    if (!roomId || !room || room.status !== 'active' || !showTypingSetting) return;

    if (!isTypingSentRef.current && value.trim().length > 0) {
      isTypingSentRef.current = true;
      void setRoomTyping(roomId, isParticipantA, true);
    }

    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      if (isTypingSentRef.current) {
        isTypingSentRef.current = false;
        void setRoomTyping(roomId, isParticipantA, false);
      }
    }, 1500);
  };

  const handleSend = async (bypassPii: boolean = false) => {
    if (!roomId || !room || room.status !== 'active' || sending) return;

    const moderation = moderateMessage(draft, piiGuard && !bypassPii);
    if (!moderation.allowed) {
      setErrorBanner(moderation.blockedReason || 'Message could not be sent.');
      return;
    }

    if (moderation.piiWarnings.length > 0 && !bypassPii) {
      setPendingPiiWarnings(moderation.piiWarnings);
      return;
    }

    const now = Date.now();
    const rate = checkSpamRateLimit(sendHistoryRef.current, now);
    if (!rate.allowed) {
      setErrorBanner('Please slow down slightly before sending another message.');
      return;
    }

    setErrorBanner(null);
    setPendingPiiWarnings([]);
    setSending(true);
    const outgoingText = moderation.sanitizedText;
    const outgoingReply = replyTarget;
    setDraft('');
    setReplyTarget(null);
    setEmojiOpen(false);
    setSelectedMsgId(null);
    sendHistoryRef.current = [...sendHistoryRef.current.filter((ts) => now - ts < 4000), now];

    try {
      soundEngine.unlock();
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      isTypingSentRef.current = false;
      await sendChatMessage(roomId, activeUid, alias, outgoingText, outgoingReply);
      void setRoomTyping(roomId, isParticipantA, false);
      soundEngine.play('sent', soundPrefs);
    } catch {
      setDraft(outgoingText);
      setReplyTarget(outgoingReply);
      setErrorBanner('Failed to send message. Please check your connection.');
    } finally {
      setSending(false);
    }
  };

  const handleReactToMessage = async (msg: ChatMessage, emoji: string) => {
    if (!roomId || phase !== 'active') return;
    setSelectedMsgId(null);
    soundEngine.play('notification', soundPrefs);
    await toggleMessageReaction(roomId, msg.id, activeUid, emoji, msg.reactions);
  };

  const handleReplyToMessage = (msg: ChatMessage) => {
    const isMine = msg.senderId === activeUid;
    setReplyTarget({
      messageId: msg.id,
      senderAlias: isMine ? 'You' : msg.senderAlias || partnerAlias,
      text: msg.text.slice(0, 140),
    });
    setSelectedMsgId(null);
    window.setTimeout(() => composerInputRef.current?.focus(), 40);
  };

  const handleCreateInvite = async () => {
    setErrorBanner(null);
    try {
      await leaveMatchmakingQueue(activeUid);
      const id = await createInviteRoom(activeUid, alias, prefs, shareInterestsSetting);
      setRoomId(id);
      setPhase('waiting_invite');
      soundEngine.play('notification', soundPrefs);
      showToast('Invite room created. Share the link to begin.');
    } catch {
      setErrorBanner('Could not create an invite room right now.');
    }
  };

  const handleCopyInvite = async () => {
    if (!roomId) return;
    const url = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      soundEngine.play('notification', soundPrefs);
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      setErrorBanner(`Share this link: ${url}`);
    }
  };

  const handleLeaveConversation = async () => {
    if (phase === 'active' && !leaveArmed) {
      setLeaveArmed(true);
      return;
    }
    setLeaveArmed(false);
    if (roomId && (phase === 'active' || phase === 'waiting_invite')) {
      await endRoom(roomId, activeUid, 'left');
      setEndedAtMs(Date.now());
      soundEngine.play('ended', soundPrefs);
      setPhase('ended');
    } else if (phase === 'matching') {
      await leaveMatchmakingQueue(activeUid);
      void updatePresenceStatus('online', prefs.community);
      onBackHome();
    } else {
      onBackHome();
    }
  };

  const handleStartNewConversation = async () => {
    if (roomId && (phase === 'active' || phase === 'waiting_invite')) {
      await endRoom(roomId, activeUid, 'left');
    }
    prevRoomStatusRef.current = null;
    rematchJumpedRef.current = null;
    setRoom(null);
    setRoomId(null);
    setMessages([]);
    setDraft('');
    setReplyTarget(null);
    setSelectedMsgId(null);
    setPendingPiiWarnings([]);
    setErrorBanner(null);
    setLeaveArmed(false);
    setEndedAtMs(null);
    setSavedTranscript(false);
    setMatchCycle((prev) => prev + 1);
  };

  const handleTalkAgain = async () => {
    if (!room || !partnerUid || partnerUid === 'OPEN' || secondsLeft <= 0 || rematchBusy) return;
    if (room.endedReason === 'blocked' || room.endedReason === 'reported') return;
    setRematchBusy(true);
    try {
      soundEngine.play('notification', soundPrefs);
      const res = await requestTalkAgain(
        room,
        isParticipantA,
        partnerUid,
        partnerAlias,
        activeUid,
        alias,
      );
      if (res.rematchRoomId && rematchJumpedRef.current !== res.rematchRoomId) {
        rematchJumpedRef.current = res.rematchRoomId;
        prevRoomStatusRef.current = null;
        setRoomId(res.rematchRoomId);
        setMessages([]);
        setSavedTranscript(false);
        setEndedAtMs(null);
        lastMsgCountRef.current = 0;
        setPhase('active');
        soundEngine.play('matched', soundPrefs);
        showToast('Connected again!');
      } else {
        showToast('Rematch requested — waiting for partner.');
      }
    } finally {
      setRematchBusy(false);
    }
  };

  const handleSaveTranscript = () => {
    const existing = loadSavedChats();
    const alreadySaved = Boolean(roomId && existing.some((c) => c.roomId === roomId));
    setAlreadySavedThisRoom(alreadySaved);
    setSavesLeftToday(getSavesLeftToday());
    if (savedTranscript || alreadySaved) {
      setSavedDrawerOpen(true);
      return;
    }
    setSaveConfirmOpen(true);
  };

  const handleConfirmSaveChat = () => {
    if (!roomId) {
      setSaveConfirmOpen(false);
      return;
    }
    const result = saveChatLocally({
      roomId,
      partnerAlias,
      communityLabel,
      messages: messages.map((m) => ({
        id: m.id,
        sender: m.senderId === activeUid ? 'me' : 'stranger',
        text: m.text,
        timeLabel: m.createdAt ? formatMessageTime(m.createdAt.toDate()) : '',
      })),
    });

    if (result.ok) {
      setSavedTranscript(true);
      setAlreadySavedThisRoom(true);
      setSavesLeftToday(result.remainingToday);
      setSaveConfirmOpen(false);
      soundEngine.play('notification', soundPrefs);
      showToast('Saved on this phone for 72 hours.');
      setSavedDrawerOpen(true);
    } else if (result.reason === 'limit') {
      setSavesLeftToday(0);
      setSaveConfirmOpen(false);
      showToast('Daily limit reached (5 of 5 saves today).');
    } else {
      setSaveConfirmOpen(false);
      showToast('Could not save chat in this browser.');
    }
  };

  const handleBlockPartner = async () => {
    if (!partnerUid || partnerUid === 'OPEN') return;
    try {
      addLocalBlockedUser(partnerUid, partnerAlias);
      if (user) {
        await blockParticipant(user.uid, partnerUid, partnerAlias, roomId);
      } else if (roomId) {
        await endRoom(roomId, activeUid, 'blocked');
      }
      setEndedAtMs(Date.now());
      soundEngine.play('ended', soundPrefs);
      showToast(`${partnerAlias} has been blocked.`);
      setPhase('ended');
    } catch {
      setErrorBanner('Could not block this participant. Please try again.');
    }
  };

  const handleSubmitReport = async (
    category: ReportCategory,
    details: string,
    endConversation: boolean,
  ) => {
    if (!roomId || !partnerUid || partnerUid === 'OPEN') return;
    await submitSafetyReport(activeUid, partnerUid, roomId, category, details, endConversation);
    showToast('Safety report submitted for moderation.');
    if (endConversation) {
      setEndedAtMs(Date.now());
      soundEngine.play('ended', soundPrefs);
      setPhase('ended');
    }
  };

  const handleBackHomeSafe = async () => {
    if (phase === 'matching') {
      await leaveMatchmakingQueue(activeUid);
    } else if (roomId && (phase === 'active' || phase === 'waiting_invite')) {
      await endRoom(roomId, activeUid, 'left');
    }
    void updatePresenceStatus('online', prefs.community);
    onBackHome();
  };

  const canModeratePartner = Boolean(
    room && partnerUid && partnerUid !== 'OPEN' && (phase === 'active' || phase === 'ended'),
  );

  const communityLabel = (room?.community || prefs.community) === 'bangladesh' ? 'Bangladesh' : 'Worldwide';
  const languageLabel = room?.language || prefs.language;

  const statusText =
    phase === 'matching'
      ? 'Finding match'
      : phase === 'waiting_invite'
        ? 'Waiting for friend'
        : phase === 'active'
          ? partnerAlias
          : room?.endedBy === activeUid
            ? 'You left'
            : 'Stranger left';

  const endedReasonText =
    room?.endedBy && room.endedBy !== activeUid
      ? 'Stranger left the chat.'
      : room?.endedReason === 'blocked'
        ? 'This participant has been blocked.'
        : room?.endedReason === 'reported'
          ? 'Conversation closed after your report.'
          : 'You left the chat.';

  const canRematch =
    Boolean(room && partnerUid && partnerUid !== 'OPEN') &&
    room?.endedReason !== 'blocked' &&
    room?.endedReason !== 'reported' &&
    secondsLeft > 0;

  return (
    <div className="h-[100dvh] w-full flex bg-[var(--vk-bg)] text-[var(--vk-text)] overflow-hidden">
      {/* Desktop Context Rail */}
      <aside className="hidden lg:flex lg:w-72 shrink-0 flex-col justify-between border-r border-[var(--vk-border)] bg-[var(--vk-bg-elevated)]/70 p-6">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => void handleBackHomeSafe()}
            className="inline-flex items-center gap-2 rounded-xl py-1 pr-2 hover:bg-[var(--vk-accent-soft)] transition-colors"
          >
            <BrandLogo variant="lockup" size="sm" />
          </button>

          <div className="border-t border-[var(--vk-border)] pt-5">
            <p className="text-xs font-medium text-[var(--vk-muted)]">Your Anonymous Alias</p>
            <p className="mt-1 font-display text-base font-semibold text-[var(--vk-text)]">
              {alias}
            </p>
            <p className="mt-1 text-xs text-[var(--vk-muted)]">
              No login required. Personal details stay private.
            </p>
          </div>

          <div className="border-t border-[var(--vk-border)] pt-5">
            <p className="text-xs font-medium text-[var(--vk-muted)]">Community Room</p>
            <p className="mt-1 text-sm font-medium text-[var(--vk-text)]">
              {communityLabel} · {languageLabel}
            </p>
            {liveCounts.onlineTotal !== null && (
              <p className="mt-1.5 text-xs text-[var(--vk-muted)]">
                <span className="font-mono-num text-[var(--vk-primary)]">
                  {liveCounts.onlineTotal}
                </span>{' '}
                {liveCounts.onlineTotal === 1 ? 'person online' : 'people online'} right now
              </p>
            )}
          </div>

          {(room?.sharedInterests?.length || prefs.interests.length > 0) && (
            <div className="border-t border-[var(--vk-border)] pt-5">
              <p className="text-xs font-medium text-[var(--vk-muted)]">
                {room?.sharedInterests?.length ? 'Shared Interests' : 'Selected Interests'}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--vk-text)]">
                {(room?.sharedInterests?.length ? room.sharedInterests : prefs.interests).join(
                  ' · ',
                )}
              </p>
            </div>
          )}

          <div className="border-t border-[var(--vk-border)] pt-5 space-y-2">
            <button
              type="button"
              onClick={() => onOpenSettings('sound')}
              className="w-full text-left text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-primary)] transition-colors py-1"
            >
              Sound &amp; Volume ({soundPrefs.enabled ? `${Math.round(soundPrefs.volume * 100)}%` : 'Muted'})
            </button>
            <button
              type="button"
              onClick={() => onOpenSettings('privacy')}
              className="w-full text-left text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-primary)] transition-colors py-1"
            >
              Privacy &amp; Contact-Info Guard ({piiGuard ? 'On' : 'Off'})
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2.5 text-xs text-[var(--vk-muted)] pt-5 border-t border-[var(--vk-border)]">
          <Shield className="h-4 w-4 shrink-0 text-[var(--vk-primary)] mt-0.5" />
          <span>Tap or click any message to react with an emoji or reply.</span>
        </div>
      </aside>

      {/* Main Dotted Chat Column */}
      <section className="flex-1 min-w-0 flex flex-col relative vk-dotted-canvas">
        {/* Floating Rounded Top Header Card (inspired by reference screenshots) */}
        <header className="shrink-0 z-20 px-3 pt-2.5 pb-1.5 sm:px-5 sm:pt-3">
          <div className="mx-auto max-w-3xl flex h-14 sm:h-16 items-center justify-between gap-2.5 rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/94 px-3 sm:px-4 shadow-lg backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => void handleBackHomeSafe()}
                aria-label="Back to MES Stranger home"
                className="flex items-center justify-center rounded-xl p-0.5 hover:bg-[var(--vk-accent-soft)] transition-colors shrink-0"
              >
                <BrandLogo variant="icon" size="sm" />
              </button>

              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-semibold leading-tight truncate">
                  {statusText}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[var(--vk-muted)]">
                  <span className="relative flex h-2 w-2 shrink-0">
                    {phase === 'active' && (
                      <span className="vk-live-ring absolute inline-flex h-full w-full rounded-full bg-[#34D399]" />
                    )}
                    <span
                      className={`relative inline-flex h-2 w-2 rounded-full ${
                        phase === 'active'
                          ? 'bg-[#34D399]'
                          : phase === 'matching' || phase === 'waiting_invite'
                            ? 'bg-amber-400'
                            : 'bg-[var(--vk-primary)]'
                      }`}
                    />
                  </span>
                  <span className="truncate font-mono-num">
                    {liveCounts.onlineTotal !== null
                      ? `${liveCounts.onlineTotal} online`
                      : `${communityLabel} · ${languageLabel}`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={soundPrefs.enabled ? 'Mute conversation sounds' : 'Enable conversation sounds'}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--vk-muted)] hover:bg-[var(--vk-accent-soft)] hover:text-[var(--vk-text)] transition-colors"
              >
                {soundPrefs.enabled ? (
                  <Volume2 className="h-4 w-4 text-[var(--vk-primary)]" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>

              <ChatMenu
                open={menuOpen}
                onToggle={() => setMenuOpen((prev) => !prev)}
                onClose={() => setMenuOpen(false)}
                canModeratePartner={canModeratePartner}
                isDark={isDark}
                soundEnabled={soundPrefs.enabled}
                onBackHome={() => void handleBackHomeSafe()}
                onReport={() => setReportOpen(true)}
                onBlock={() => void handleBlockPartner()}
                onToggleSound={onToggleSound}
                onToggleTheme={onToggleTheme}
                onOpenSettings={onOpenSettings}
              />
            </div>
          </div>
        </header>

        {/* Status Toast Notification */}
        <AnimatePresence>
          {statusNotice && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="absolute bottom-[78px] left-1/2 -translate-x-1/2 z-30 rounded-full border border-[var(--vk-primary)]/40 bg-[var(--vk-card)]/95 px-4 py-1.5 text-xs font-medium text-[var(--vk-primary)] shadow-lg backdrop-blur-md whitespace-nowrap pointer-events-none"
            >
              {statusNotice}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable Message & State Viewport */}
        <div
          ref={messageListRef}
          className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-4 flex flex-col"
        >
          {phase === 'matching' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="m-auto max-w-md w-full rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/94 p-7 sm:p-8 text-center shadow-xl backdrop-blur-md"
            >
              <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-[var(--vk-border)]" />
                <div className="vk-orbit-slow absolute inset-0 rounded-full border-2 border-transparent border-t-[var(--vk-primary)] border-r-[var(--vk-secondary)]" />
                <BrandLogo variant="icon" size="md" animated />
              </div>

              <h2 className="mt-6 font-display text-xl font-semibold tracking-tight">
                Looking for someone new...
              </h2>
              <p className="mt-2 text-sm text-[var(--vk-muted)]">
                Searching <strong className="text-[var(--vk-text)]">{communityLabel}</strong> for{' '}
                {languageLabel}.
              </p>
              {liveCounts.waitingCount !== null && (
                <p className="mt-2 text-xs text-[var(--vk-muted)] font-mono-num">
                  {liveCounts.waitingCount} in queue right now
                </p>
              )}

              <p className="mt-4 text-xs leading-relaxed text-[var(--vk-muted)]">
                Matching connects real people with no bots or fake profiles. Want to chat
                immediately? Share a private invite link below.
              </p>

              <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCreateInvite()}
                  className="flex-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[var(--vk-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--vk-on-primary)] hover:bg-[var(--vk-primary-hover)] vk-glow-button"
                >
                  <Link2 className="h-4 w-4" />
                  Create Invite Link
                </button>
                <button
                  type="button"
                  onClick={() => void handleLeaveConversation()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[var(--vk-border)] px-4 py-2.5 text-sm font-medium text-[var(--vk-muted)] hover:text-[var(--vk-text)]"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          )}

          {phase === 'waiting_invite' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="m-auto max-w-md w-full rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/95 p-7 text-center shadow-xl"
            >
              <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-[var(--vk-border)]" />
                <div className="vk-orbit-slow absolute inset-0 rounded-full border-2 border-transparent border-t-[var(--vk-primary)]" />
                <Link2 className="h-7 w-7 text-[var(--vk-primary)]" />
              </div>

              <h2 className="mt-5 font-display text-xl font-semibold">
                Invite room is open
              </h2>
              <p className="mt-2 text-sm text-[var(--vk-muted)]">
                Share this link with a friend or open it in another tab to talk directly in real
                time—no login required.
              </p>

              <button
                type="button"
                onClick={() => void handleCopyInvite()}
                className="mt-5 w-full inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[var(--vk-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--vk-on-primary)] hover:bg-[var(--vk-primary-hover)] vk-glow-button"
              >
                {copiedInvite ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedInvite ? 'Invite link copied!' : 'Copy Invite Link'}
              </button>

              <button
                type="button"
                onClick={() => void handleStartNewConversation()}
                className="mt-3 w-full rounded-2xl border border-[var(--vk-border)] py-2.5 text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-text)]"
              >
                Return to live matching queue
              </button>
            </motion.div>
          )}

          {(phase === 'active' || phase === 'ended') && (
            <div className="flex-1 flex flex-col gap-2.5 max-w-3xl w-full mx-auto">
              {/* Subtle Connected Header */}
              <div className="my-1.5 text-center">
                <p className="text-[11px] sm:text-xs text-[var(--vk-muted)]">
                  Connected with{' '}
                  <span className="font-semibold text-[var(--vk-text)]">{partnerAlias}</span>
                  {room?.sharedInterests && room.sharedInterests.length > 0 && (
                    <> · Shared: {room.sharedInterests.join(', ')}</>
                  )}
                </p>
              </div>

              {/* Empty chat prompt */}
              {messages.length === 0 && phase === 'active' && (
                <div className="my-auto text-center px-4 py-8">
                  <p className="font-display text-base font-medium text-[var(--vk-text)]">
                    Every stranger has a story.
                  </p>
                  <p className="mt-1 text-xs text-[var(--vk-muted)]">
                    Say hello — tap any message once to react or reply.
                  </p>
                </div>
              )}

              {/* Messages with Single-Tap Emoji Reactions & Reply Quote Previews */}
              <AnimatePresence initial={false}>
                {messages.map((msg, idx) => {
                  const isMine = activeUid === msg.senderId;
                  const createdMs = msg.createdAt ? msg.createdAt.toMillis() : 0;
                  const isSeen = isMine && partnerLastReadMs >= createdMs && createdMs > 0;
                  const timeStr = msg.createdAt
                    ? formatMessageTime(msg.createdAt.toDate())
                    : 'Sending...';
                  const isSelected = selectedMsgId === msg.id && phase === 'active';
                  const reactionValues = Object.values(msg.reactions || {}).filter(Boolean);
                  const myReaction = msg.reactions?.[activeUid];
                  const showInlineStatus = isMine && idx === lastOutgoingIdx;

                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} ${
                        reactionValues.length > 0 ? 'mb-2.5' : ''
                      }`}
                    >
                      {/* Floating Emoji Reaction & Reply Bar (revealed on single tap/click) */}
                      <AnimatePresence>
                        {isSelected && (
                          <motion.div
                            data-msg-interactive="true"
                            initial={{ opacity: 0, scale: 0.88, y: 6 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 4 }}
                            transition={{ duration: 0.14 }}
                            className={`mb-1.5 z-30 flex items-center gap-0.5 rounded-full border border-[var(--vk-primary)]/35 bg-[var(--vk-card)] px-2 py-1 shadow-2xl ${
                              isMine ? 'self-end' : 'self-start'
                            }`}
                          >
                            {REACTION_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleReactToMessage(msg, emoji)}
                                aria-label={`React with ${emoji}`}
                                className={`flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 ${
                                  myReaction === emoji
                                    ? 'bg-[var(--vk-accent-soft)] ring-1 ring-[var(--vk-primary)]'
                                    : 'hover:bg-[var(--vk-accent-soft)]'
                                }`}
                              >
                                {emoji}
                              </button>
                            ))}
                            <span className="mx-1 h-5 w-px bg-[var(--vk-border)]" aria-hidden="true" />
                            <button
                              type="button"
                              onClick={() => handleReplyToMessage(msg)}
                              aria-label="Reply to message"
                              className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--vk-primary)] hover:bg-[var(--vk-accent-soft)]"
                            >
                              <Reply className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Reply</span>
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Tappable Message Bubble */}
                      <div className="relative max-w-[82%] sm:max-w-[70%]">
                        <button
                          type="button"
                          data-msg-interactive="true"
                          onClick={() => {
                            if (phase !== 'active') return;
                            setSelectedMsgId((prev) => (prev === msg.id ? null : msg.id));
                          }}
                          title={phase === 'active' ? 'Tap to react or reply' : timeStr}
                          className={`w-full text-left rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words shadow-sm transition-all ${
                            isMine
                              ? 'vk-outgoing-bubble rounded-br-md font-medium'
                              : 'border border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-text)] rounded-bl-md'
                          } ${isSelected ? 'ring-2 ring-[var(--vk-primary)]/70' : ''}`}
                        >
                          {/* Optional Quoted Reply Inset Box */}
                          {msg.replyTo && (
                            <div
                              className={`mb-2 rounded-xl px-2.5 py-1.5 text-xs leading-snug ${
                                isMine
                                  ? 'bg-[#06101C]/15 border-l-2 border-[#06101C]/45 text-[#06101C]'
                                  : 'bg-[var(--vk-bg-elevated)] border-l-2 border-[var(--vk-primary)] text-[var(--vk-muted)]'
                              }`}
                            >
                              <p className="font-semibold opacity-90">{msg.replyTo.senderAlias}</p>
                              <p className="truncate opacity-80">{msg.replyTo.text}</p>
                            </div>
                          )}

                          <span className="whitespace-pre-wrap">{msg.text}</span>
                        </button>

                        {/* Overlapping Reaction Pill Badge (bottom corner like screenshot) */}
                        {reactionValues.length > 0 && (
                          <button
                            type="button"
                            data-msg-interactive="true"
                            onClick={() => {
                              if (phase !== 'active') return;
                              setSelectedMsgId((prev) => (prev === msg.id ? null : msg.id));
                            }}
                            aria-label="Message reactions"
                            className={`absolute -bottom-3 ${
                              isMine ? 'right-2.5' : 'left-2.5'
                            } inline-flex items-center gap-0.5 rounded-full border border-[var(--vk-border)] bg-[var(--vk-card)] px-2 py-0.5 text-xs shadow-md`}
                          >
                            {reactionValues.map((emoji, rIdx) => (
                              <span key={`${emoji}-${rIdx}`}>{emoji}</span>
                            ))}
                          </button>
                        )}
                      </div>

                      {/* Inline "Sent" / "Seen" status text under latest outgoing bubble */}
                      {showInlineStatus && (
                        <div
                          className={`${
                            reactionValues.length > 0 ? 'mt-3.5' : 'mt-0.5'
                          } pr-1 flex items-center gap-1.5 text-[11px] font-medium`}
                        >
                          {isSeen ? (
                            <span className="text-[var(--vk-primary)]">Seen</span>
                          ) : (
                            <span className="text-[var(--vk-muted)]">Sent</span>
                          )}
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {/* Typing Indicator */}
              <AnimatePresence>
                {partnerTyping && phase === 'active' && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    className="flex items-start mt-1"
                  >
                    <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-[var(--vk-border)] bg-[var(--vk-card)] px-4 py-3">
                      <span className="vk-typing-dot-1 h-1.5 w-1.5 rounded-full bg-[var(--vk-primary)]" />
                      <span className="vk-typing-dot-2 h-1.5 w-1.5 rounded-full bg-[var(--vk-primary)]" />
                      <span className="vk-typing-dot-3 h-1.5 w-1.5 rounded-full bg-[var(--vk-primary)]" />
                      <span className="sr-only">{partnerAlias} is typing</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Ended Chat / Stranger Left Card (matching reference screenshot 1 in Veylora Blue/Black) */}
              <AnimatePresence>
                {phase === 'ended' && (
                  <motion.div
                    initial={{ opacity: 0, y: 14, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="my-4 w-full max-w-sm mx-auto flex flex-col items-center gap-4"
                  >
                    <p className="text-sm font-semibold text-rose-400 text-center">
                      {endedReasonText}
                    </p>

                    <div className="w-full rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/95 p-4 sm:p-5 shadow-2xl space-y-4">
                      {/* Talk Again mutual rematch button */}
                      <div className="space-y-2.5 text-center">
                        <button
                          type="button"
                          disabled={!canRematch || selfTalkAgain || rematchBusy}
                          onClick={() => void handleTalkAgain()}
                          className={`w-full inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all disabled:opacity-55 disabled:cursor-not-allowed ${
                            partnerTalkAgain && !selfTalkAgain
                              ? 'border-[var(--vk-primary)] bg-[var(--vk-primary)] text-[var(--vk-on-primary)] vk-glow-button'
                              : 'border-[var(--vk-primary)]/35 bg-[var(--vk-accent-soft)] text-[var(--vk-primary)] hover:bg-[var(--vk-primary)]/20'
                          }`}
                        >
                          <RefreshCw className={`h-4 w-4 ${rematchBusy ? 'animate-spin' : ''}`} />
                          <span>
                            {selfTalkAgain
                              ? `Waiting for partner... (${secondsLeft}s)`
                              : partnerTalkAgain && canRematch
                                ? `Partner wants to talk again (${secondsLeft}s)`
                                : canRematch
                                  ? 'Talk again'
                                  : 'Talk again (expired)'}
                          </span>
                        </button>
                        <p className="text-xs leading-relaxed text-[var(--vk-muted)]">
                          {canRematch
                            ? 'Ended by mistake? Both of you must tap it within a minute.'
                            : 'The 1-minute rematch window has closed.'}
                        </p>
                      </div>

                      <div className="border-t border-[var(--vk-border)] pt-4 space-y-3 text-center">
                        <p className="text-sm font-semibold text-[var(--vk-text)]">
                          Chat over. Talk to someone new?
                        </p>

                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => void handleBackHomeSafe()}
                            className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50"
                          >
                            Home
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleStartNewConversation()}
                            className="inline-flex min-h-[46px] items-center justify-center rounded-2xl bg-[var(--vk-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--vk-on-primary)] hover:bg-[var(--vk-primary-hover)] vk-glow-button"
                          >
                            New chat
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleSaveTranscript}
                          className="w-full inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)]/80 px-4 py-2.5 text-sm font-medium text-[var(--vk-text)] hover:border-[var(--vk-primary)]/40"
                        >
                          {savedTranscript ? (
                            <Check className="h-4 w-4 text-[var(--vk-primary)]" />
                          ) : (
                            <Bookmark className="h-4 w-4 text-[var(--vk-muted)]" />
                          )}
                          <span>
                            {savedTranscript ? 'Saved · View saved chats' : 'Save chat on this phone'}
                          </span>
                        </button>
                      </div>

                      <SponsoredBanner variant="card" />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div ref={scrollEndRef} />
            </div>
          )}
        </div>

        {/* Inline Reply Preview / Error / PII Warning */}
        <AnimatePresence>
          {(replyTarget || errorBanner || pendingPiiWarnings.length > 0) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="shrink-0 px-3 sm:px-6 pb-1.5 max-w-3xl w-full mx-auto space-y-1.5"
            >
              {replyTarget && phase === 'active' && (
                <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[var(--vk-primary)]/35 bg-[var(--vk-card)]/95 px-3.5 py-2 text-xs">
                  <div className="min-w-0 border-l-2 border-[var(--vk-primary)] pl-2.5">
                    <p className="font-semibold text-[var(--vk-primary)]">
                      Replying to {replyTarget.senderAlias}
                    </p>
                    <p className="truncate text-[var(--vk-muted)]">{replyTarget.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    aria-label="Cancel reply"
                    className="p-1 text-[var(--vk-muted)] hover:text-[var(--vk-text)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {errorBanner && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-400">
                  <span>{errorBanner}</span>
                  <button
                    type="button"
                    onClick={() => setErrorBanner(null)}
                    aria-label="Dismiss message"
                    className="p-0.5 hover:text-red-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {pendingPiiWarnings.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Privacy notice: message looks like it includes{' '}
                      <strong>{pendingPiiWarnings.join(', ')}</strong>.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingPiiWarnings([])}
                      className="rounded-lg border border-amber-400/30 px-2.5 py-1 hover:bg-amber-400/10"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSend(true)}
                      className="rounded-lg bg-amber-400 px-2.5 py-1 font-semibold text-[#081221]"
                    >
                      Send anyway
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Floating Pill Composer Bar (matching reference screenshots) */}
        <div className="shrink-0 bg-[var(--vk-bg)]/85 backdrop-blur-md px-3 sm:px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-3xl flex items-center gap-2 relative">
            {/* Left Pill Action: Stop / Sure? / Next / Cancel */}
            <button
              type="button"
              onClick={() => {
                if (phase === 'ended') {
                  void handleStartNewConversation();
                } else {
                  void handleLeaveConversation();
                }
              }}
              aria-label={
                phase === 'ended'
                  ? 'Start next chat'
                  : leaveArmed
                    ? 'Confirm leaving conversation'
                    : 'Leave conversation'
              }
              className={`min-h-[46px] min-w-[76px] shrink-0 inline-flex items-center justify-center rounded-full px-4 text-sm font-semibold transition-all whitespace-nowrap ${
                phase === 'ended'
                  ? 'bg-[#F1F7FF] text-[#080D18] shadow-md hover:bg-white'
                  : leaveArmed
                    ? 'bg-[#FB7185] text-[#080D18] shadow-[0_0_24px_-6px_rgba(251,113,133,0.85)]'
                    : 'border border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50'
              }`}
            >
              {phase === 'ended'
                ? 'Next'
                : leaveArmed
                  ? 'Sure?'
                  : phase === 'matching'
                    ? 'Cancel'
                    : 'Stop'}
            </button>

            {/* Center Rounded Pill Input with Inline Emoji Picker */}
            <div
              ref={emojiRef}
              className="relative flex-1 min-w-0 flex items-center rounded-full border border-[var(--vk-border)] bg-[var(--vk-card)]/90 focus-within:border-[var(--vk-primary)] transition-colors px-2"
            >
              <button
                type="button"
                disabled={phase !== 'active'}
                onClick={() => setEmojiOpen((prev) => !prev)}
                aria-label="Open emoji picker"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--vk-muted)] hover:bg-[var(--vk-accent-soft)] hover:text-[var(--vk-text)] disabled:opacity-40 transition-colors"
              >
                <Smile className="h-5 w-5" />
              </button>

              <AnimatePresence>
                {emojiOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute bottom-14 left-0 z-30 w-64 rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)] p-2.5 shadow-2xl grid grid-cols-6 gap-1"
                  >
                    {QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          handleTypingChange(`${draft}${emoji}`);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-lg hover:bg-[var(--vk-accent-soft)] transition-colors"
                      >
                        {emoji}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>

              <input
                ref={composerInputRef}
                type="text"
                disabled={phase !== 'active'}
                maxLength={MAX_MESSAGE_LENGTH}
                value={draft}
                onChange={(e) => handleTypingChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend(false);
                  }
                }}
                placeholder={
                  phase === 'active'
                    ? 'Type a message'
                    : phase === 'matching'
                      ? 'Finding match...'
                      : phase === 'waiting_invite'
                        ? 'Waiting for friend...'
                        : 'Type a message'
                }
                aria-label="Message input"
                className="flex-1 min-w-0 min-h-[44px] bg-transparent pr-3 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)] focus:outline-none disabled:opacity-50"
              />
            </div>

            {/* Right Circular Send Button */}
            <motion.button
              type="button"
              disabled={phase !== 'active' || !draft.trim() || sending}
              whileTap={{ scale: 0.9 }}
              onClick={() => void handleSend(false)}
              aria-label="Send message"
              className="flex h-[46px] w-[46px] min-h-[46px] min-w-[46px] shrink-0 items-center justify-center rounded-full bg-[var(--vk-primary)] text-[var(--vk-on-primary)] transition-all hover:bg-[var(--vk-primary-hover)] disabled:opacity-35 disabled:cursor-not-allowed vk-glow-button"
            >
              <Send className="h-4 w-4 -translate-x-[1px] translate-y-[0.5px]" />
            </motion.button>
          </div>
        </div>
      </section>

      {/* Report Modal */}
      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        partnerAlias={partnerAlias}
        onSubmit={handleSubmitReport}
      />

      {/* Save Chat Confirmation Modal */}
      <SaveChatConfirmModal
        open={saveConfirmOpen}
        savesLeftToday={savesLeftToday}
        alreadySaved={alreadySavedThisRoom}
        onConfirmSave={handleConfirmSaveChat}
        onClose={() => setSaveConfirmOpen(false)}
      />

      {/* Saved Chats Drawer & Bubble Reader */}
      <SavedChatsDrawerModal
        open={savedDrawerOpen}
        onClose={() => setSavedDrawerOpen(false)}
      />
    </div>
  );
}
