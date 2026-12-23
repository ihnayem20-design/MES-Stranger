import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateFeedbackId,
  sanitizeFeedbackText,
  validateFeedbackInput,
} from './feedback.ts';

test('generateFeedbackId returns Firestore-safe ID', () => {
  const id = generateFeedbackId();
  assert.match(id, /^fb_[a-zA-Z0-9_-]{8,64}$/);
});

test('sanitizeFeedbackText strips control chars and caps length while keeping Bangla Unicode', () => {
  const out = sanitizeFeedbackText('  ভালো\u0000 লেগেছে!  ', 100);
  assert.equal(out, 'ভালো লেগেছে!');
  assert.equal(sanitizeFeedbackText('a'.repeat(1200), 1000).length, 1000);
});

test('validateFeedbackInput enforces minimum message length and valid category', () => {
  const tooShort = validateFeedbackInput({
    authorAlias: '',
    fallbackAlias: 'Sky Cloud 101',
    category: 'liked',
    message: 'hi',
    rating: 5,
  });
  assert.equal(tooShort.valid, false);

  const badCat = validateFeedbackInput({
    authorAlias: 'Nayem',
    fallbackAlias: 'Sky Cloud 101',
    category: 'hacked',
    message: 'Great app overall!',
    rating: 4,
  });
  assert.equal(badCat.valid, false);

  const ok = validateFeedbackInput({
    authorAlias: '',
    fallbackAlias: 'Sky Cloud 101',
    category: 'thoughts',
    message: '  Ei app ta khub sundor hoyeche!  ',
    rating: 5,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.authorAlias, 'Sky Cloud 101');
  assert.equal(ok.message, 'Ei app ta khub sundor hoyeche!');
  assert.equal(ok.rating, 5);

  const outOfRangeRating = validateFeedbackInput({
    authorAlias: 'Tester',
    fallbackAlias: 'Guest',
    category: 'bug',
    message: 'Fix minor spacing on mobile',
    rating: 9,
  });
  assert.equal(outOfRangeRating.valid, true);
  assert.equal(outOfRangeRating.rating, null);
});
