import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateAnonymousAlias,
  generateGuestUid,
  generateSafeRoomId,
  computeSharedInterests,
  pickBestMatch,
  type QueueCandidate,
} from './matching';

test('generateGuestUid matches Firestore safe guest ID pattern', () => {
  const id = generateGuestUid();
  assert.match(id, /^g_[a-zA-Z0-9_-]{8,64}$/);
});

test('generateAnonymousAlias is deterministic and non-empty', () => {
  const a1 = generateAnonymousAlias('uid_alpha_123');
  const a2 = generateAnonymousAlias('uid_alpha_123');
  const b = generateAnonymousAlias('uid_beta_456');
  assert.equal(a1, a2);
  assert.notEqual(a1, b);
  assert.ok(a1.length <= 40);
});

test('generateSafeRoomId matches Firestore safe ID regex', () => {
  const id = generateSafeRoomId('vk');
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
});

test('computeSharedInterests matches case-insensitively and caps at 5', () => {
  const shared = computeSharedInterests(
    ['Music', 'Travel', 'Books', 'Art', 'Food', 'Gaming'],
    ['music', 'books', 'art', 'food', 'gaming', 'travel'],
  );
  assert.equal(shared.length, 5);
  assert.ok(shared.includes('Music'));
});

test('pickBestMatch excludes self, blocked users, mismatched community, and favors shared interests', () => {
  const candidates: QueueCandidate[] = [
    {
      uid: 'me',
      alias: 'Self',
      community: 'worldwide',
      language: 'English',
      interests: ['Music'],
      status: 'waiting',
    },
    {
      uid: 'blocked_u',
      alias: 'Blocked',
      community: 'worldwide',
      language: 'English',
      interests: ['Music', 'Travel'],
      status: 'waiting',
    },
    {
      uid: 'wrong_comm',
      alias: 'BD',
      community: 'bangladesh',
      language: 'English',
      interests: ['Music', 'Travel'],
      status: 'waiting',
    },
    {
      uid: 'weak_match',
      alias: 'Weak',
      community: 'worldwide',
      language: 'Any Language',
      interests: ['Food'],
      status: 'waiting',
    },
    {
      uid: 'strong_match',
      alias: 'Strong',
      community: 'worldwide',
      language: 'English',
      interests: ['Music', 'Travel'],
      status: 'waiting',
    },
  ];

  const picked = pickBestMatch(
    'me',
    'worldwide',
    'English',
    ['Music', 'Travel'],
    candidates,
    new Set(['blocked_u']),
  );

  assert.ok(picked);
  assert.equal(picked.candidate.uid, 'strong_match');
  assert.deepEqual(picked.sharedInterests, ['Music', 'Travel']);
});
