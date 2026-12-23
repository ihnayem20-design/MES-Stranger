import type { Timestamp } from 'firebase/firestore';

export type CommunityId = 'worldwide' | 'bangladesh';

export type AppView = 'home' | 'verify' | 'chat' | 'admin' | 'questions';

export type AccentTheme = 'blue' | 'yellow' | 'green' | 'red';

export interface AccentThemeOption {
  id: AccentTheme;
  label: string;
  swatch: string;
  ring: string;
}

export const ACCENT_THEMES: AccentThemeOption[] = [
  { id: 'yellow', label: 'Yellow', swatch: '#FACC15', ring: 'rgba(250, 204, 21, 0.55)' },
  { id: 'blue', label: 'Light Blue', swatch: '#83D8FF', ring: 'rgba(131, 216, 255, 0.55)' },
  { id: 'green', label: 'Light Green', swatch: '#4ADE80', ring: 'rgba(74, 222, 128, 0.55)' },
  { id: 'red', label: 'Red', swatch: '#F87171', ring: 'rgba(248, 113, 113, 0.55)' },
];

export type RoomStatus = 'waiting_invite' | 'active' | 'ended';

export type EndedReason = 'left' | 'blocked' | 'reported';

export type ReportCategory =
  | 'harassment'
  | 'spam'
  | 'inappropriate'
  | 'personal_info'
  | 'other';

export type FeedbackCategory = 'liked' | 'bug' | 'suggestion' | 'thoughts';

export type FeedbackStatus = 'new' | 'reviewed';

export interface FeedbackEntry {
  id: string;
  senderId: string;
  authorAlias: string;
  community: CommunityId;
  category: FeedbackCategory;
  rating?: number;
  message: string;
  status: FeedbackStatus;
  createdAt: Timestamp | null;
}

export interface SafetyReportRecord {
  id: string;
  reporterId: string;
  reportedUserId: string;
  roomId: string;
  category: ReportCategory;
  details: string;
  status: string;
  createdAt: Timestamp | null;
}

export const FEEDBACK_CATEGORIES: {
  id: FeedbackCategory;
  label: string;
  placeholder: string;
}[] = [
  {
    id: 'liked',
    label: 'What I Liked',
    placeholder: 'Tell us what you enjoyed about MES Stranger...',
  },
  {
    id: 'bug',
    label: 'Needs Fixing',
    placeholder: 'Describe any bug, glitch, or issue we should fix...',
  },
  {
    id: 'suggestion',
    label: 'Suggestion',
    placeholder: 'Share an idea or feature you would like to see added...',
  },
  {
    id: 'thoughts',
    label: 'My Thoughts',
    placeholder: 'Share anything on your mind privately with the owner...',
  },
];

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  ageVerified: boolean;
  preferredCommunity: CommunityId;
  preferredLanguage: string;
  interests: string[];
  shareInterests: boolean;
  showTyping: boolean;
  piiGuard: boolean;
  role: 'user';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BlockedUser {
  blockedUserId: string;
  alias: string;
  reason?: string;
  createdAt: Timestamp;
}

export interface PresenceRecord {
  uid: string;
  community: CommunityId;
  status: 'online' | 'waiting' | 'in_chat';
  lastSeen: Timestamp;
}

export interface MatchQueueEntry {
  uid: string;
  alias: string;
  community: CommunityId;
  language: string;
  interests: string[];
  status: 'waiting' | 'matched';
  roomId?: string;
  matchedWith?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ChatRoom {
  id: string;
  participantA: string;
  participantB: string;
  participantAAlias: string;
  participantBAlias: string;
  community: CommunityId;
  language: string;
  sharedInterests: string[];
  status: RoomStatus;
  endedBy?: string;
  endedReason?: EndedReason;
  typingA: boolean;
  typingB: boolean;
  lastReadA?: Timestamp;
  lastReadB?: Timestamp;
  talkAgainA?: boolean;
  talkAgainB?: boolean;
  rematchRoomId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ChatReplyRef {
  messageId: string;
  senderAlias: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderAlias: string;
  text: string;
  replyTo?: ChatReplyRef;
  reactions?: Record<string, string>;
  createdAt: Timestamp;
}

export interface SoundPreferences {
  enabled: boolean;
  volume: number; // 0 to 1
}

export interface NotificationPreferences {
  browserNotifications: boolean;
  inAppAlerts: boolean;
}

export interface MatchingPreferences {
  community: CommunityId;
  language: string;
  interests: string[];
}

export interface AnnouncementItem {
  id: string;
  date: string;
  title: string;
  summary: string;
  category: string;
}

export const MAX_INTERESTS = 5;
export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_REPORT_DETAILS = 500;

export const COMMUNITIES: {
  id: CommunityId;
  name: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'worldwide',
    name: 'Worldwide',
    shortLabel: 'Global',
    description: 'Open 1-on-1 conversations with verified people across time zones and languages.',
  },
  {
    id: 'bangladesh',
    name: 'Bangladesh',
    shortLabel: 'BD Space',
    description: 'Dedicated community room for Bangla and English conversations across Bangladesh and diaspora.',
  },
];

export const LANGUAGES: string[] = [
  'Any Language',
  'English',
  'Bengali',
  'Hindi',
  'Spanish',
  'Arabic',
  'Japanese',
  'French',
];

export const INTEREST_OPTIONS: string[] = [
  'Music',
  'Technology',
  'Books',
  'Movies',
  'Travel',
  'Gaming',
  'Art',
  'Late Night Talks',
  'Career',
  'Food',
];

export const QUICK_EMOJIS: string[] = [
  '😊', '👋', '😂', '🙏', '❤️', '✨', '🔥', '🎧',
  '☕', '🌙', '🌟', '👍', '🤔', '😄', '🎉', '🫶',
  '📚', '🎮', '🌍', '💬', '😌', '🚀', '🎵', '😎',
];

export const REACTION_EMOJIS: string[] = ['❤️', '😂', '😮', '😢', '👍', '🙏', '😊'];

export type QuestionReactionEmoji = '👍' | '❤️' | '😂' | '😮' | '😢';

export const QUESTION_REACTION_EMOJIS: QuestionReactionEmoji[] = ['👍', '❤️', '😂', '😮', '😢'];

export const MAX_QUESTION_TEXT_LENGTH = 400;
export const MAX_QUESTION_COMMENT_LENGTH = 300;

export interface QuestionCommentItem {
  id: string;
  name: string;
  classYear: string;
  group: string;
  text: string;
  createdAt: string;
  reactionCounts: Record<string, number>;
  totalReactions: number;
  myReaction: QuestionReactionEmoji | null;
}

export interface DailyQuestionItem {
  id: string;
  text: string;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
  reactionCounts: Record<string, number>;
  totalReactions: number;
  myReaction: QuestionReactionEmoji | null;
  comments: QuestionCommentItem[];
}

export const COMMUNITY_RULES: { label: string; description: string }[] = [
  { label: 'AGE 18', description: 'You must be 18 or older. If you are younger, please leave.' },
  { label: 'RESPECT', description: 'No harassment, threats, bullying, or hate speech.' },
  { label: 'CLEAN', description: 'No sexual content. Do not send or ask for it.' },
  { label: 'PRIVATE', description: 'No phone numbers, links, or social media handles.' },
  { label: 'HUMANS ONLY', description: 'No bots or automated agents chatting for you.' },
];

export const ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: 'v1-launch',
    date: 'Dec 2026',
    title: 'Welcome to MES Stranger',
    summary:
      'Live Worldwide and Bangladesh communities are open with real-time Cloud Firestore messaging, language filters, and interest matching.',
    category: 'Launch',
  },
  {
    id: 'v1-safety',
    date: 'Dec 2026',
    title: 'Smart Contact-Info Guard',
    summary:
      'Optional pre-send warnings help protect your privacy before you share emails, phone numbers, or social handles in a chat.',
    category: 'Safety',
  },
  {
    id: 'v1-sound',
    date: 'Dec 2026',
    title: 'Soft Acoustic Sound Engine',
    summary:
      'Subtle synthesized tones for incoming messages, match chimes, and conversation endings with independent volume control.',
    category: 'Experience',
  },
];
