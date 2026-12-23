import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDeletesIn,
  formatSavedChatTitle,
  pruneExpiredChats,
  SAVED_CHAT_TTL_MS,
  type SavedChatRecord,
} from './savedChats.ts';

test('pruneExpiredChats removes entries older than 72 hours and sorts newest first', () => {
  const now = 1_700_000_000_000;
  const items: SavedChatRecord[] = [
    {
      id: 'expired',
      roomId: 'r1',
      title: 'Old',
      partnerAlias: 'A',
      communityLabel: 'BD',
      savedAt: now - SAVED_CHAT_TTL_MS - 1000,
      expiresAt: now - 1000,
      messages: [],
    },
    {
      id: 'older',
      roomId: 'r2',
      title: 'Older',
      partnerAlias: 'B',
      communityLabel: 'BD',
      savedAt: now - 3600_000,
      expiresAt: now + SAVED_CHAT_TTL_MS - 3600_000,
      messages: [{ id: '1', sender: 'me', text: 'Hi' }],
    },
    {
      id: 'newest',
      roomId: 'r3',
      title: 'Newest',
      partnerAlias: 'C',
      communityLabel: 'Global',
      savedAt: now - 1000,
      expiresAt: now + SAVED_CHAT_TTL_MS - 1000,
      messages: [{ id: '2', sender: 'stranger', text: 'Hello' }],
    },
  ];

  const active = pruneExpiredChats(items, now);
  assert.deepEqual(
    active.map((c) => c.id),
    ['newest', 'older'],
  );
});

test('formatDeletesIn formats hours and minutes cleanly', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatDeletesIn(now + 71 * 3600_000 + 5000, now), 'deletes in 71 h');
  assert.equal(formatDeletesIn(now + 12 * 60_000, now), 'deletes in 12 m');
});

test('formatSavedChatTitle includes Chat at prefix', () => {
  const label = formatSavedChatTitle(1_700_000_000_000);
  assert.ok(label.startsWith('Chat at '));
});
