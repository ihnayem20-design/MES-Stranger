import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeMessageText,
  detectPersonalInfo,
  moderateMessage,
  checkSpamRateLimit,
  isValidReactionEmoji,
  formatTranscriptForSave,
  MAX_MESSAGE_LENGTH,
} from './moderation';

test('sanitizeMessageText trims and removes control chars while keeping Unicode', () => {
  assert.equal(sanitizeMessageText('  Hello\u0000 World  '), 'Hello World');
  assert.equal(sanitizeMessageText('নমস্কার বন্ধু'), 'নমস্কার বন্ধু');
});

test('detectPersonalInfo flags email, phone, url, and social handles', () => {
  assert.deepEqual(detectPersonalInfo('Hello, how are you?'), []);
  assert.ok(detectPersonalInfo('Reach me at user@example.com').includes('email address'));
  assert.ok(detectPersonalInfo('Call +880 1711-000000').includes('phone number'));
  assert.ok(detectPersonalInfo('Check https://example.com').includes('external link'));
  assert.ok(detectPersonalInfo('Add @veylora_user on social').includes('social handle'));
});

test('moderateMessage enforces empty, length, and severe safety filter rules', () => {
  assert.equal(moderateMessage('   ').allowed, false);
  assert.equal(moderateMessage('a'.repeat(MAX_MESSAGE_LENGTH + 1)).allowed, false);
  assert.equal(moderateMessage('you should kill yourself').allowed, false);

  const safe = moderateMessage('What music are you listening to?');
  assert.equal(safe.allowed, true);
  assert.deepEqual(safe.piiWarnings, []);

  const withPii = moderateMessage('email me test@domain.io', true);
  assert.equal(withPii.allowed, true);
  assert.equal(withPii.piiWarnings.length, 1);

  const noPiiCheck = moderateMessage('email me test@domain.io', false);
  assert.deepEqual(noPiiCheck.piiWarnings, []);
});

test('checkSpamRateLimit blocks rapid double-sends and burst flooding', () => {
  assert.equal(checkSpamRateLimit([], 1000).allowed, true);
  assert.equal(checkSpamRateLimit([900], 1000).allowed, false);
  assert.equal(checkSpamRateLimit([1000, 1500, 2000, 2500, 3000], 3500).allowed, false);
  assert.equal(checkSpamRateLimit([100, 200, 300, 400, 500], 5000).allowed, true);
});

test('isValidReactionEmoji accepts curated reactions and rejects arbitrary strings', () => {
  assert.equal(isValidReactionEmoji('❤️'), true);
  assert.equal(isValidReactionEmoji('🙏'), true);
  assert.equal(isValidReactionEmoji('😊'), true);
  assert.equal(isValidReactionEmoji('script'), false);
  assert.equal(isValidReactionEmoji(''), false);
});

test('formatTranscriptForSave formats empty and populated chat logs cleanly', () => {
  const empty = formatTranscriptForSave([], 'me', 'Stranger', 'Bangladesh');
  assert.ok(empty.includes('MES Stranger'));
  assert.ok(empty.includes('No messages'));

  const populated = formatTranscriptForSave(
    [
      { senderId: 'me', senderAlias: 'Me', text: 'Salam!', timeLabel: '9:51 PM' },
      { senderId: 'other', senderAlias: 'River Spark', text: 'Walaikum Assalam', timeLabel: '9:52 PM' },
    ],
    'me',
    'River Spark',
    'Bangladesh',
  );
  assert.ok(populated.includes('[9:51 PM] You: Salam!'));
  assert.ok(populated.includes('[9:52 PM] River Spark: Walaikum Assalam'));
});
