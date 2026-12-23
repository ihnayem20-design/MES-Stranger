import assert from 'node:assert/strict';
import test from 'node:test';
import { pickTopComment } from './questionsService';
import type { QuestionCommentItem } from '../types/veylora';

function makeComment(overrides: Partial<QuestionCommentItem>): QuestionCommentItem {
  return {
    id: overrides.id ?? 'c1',
    name: overrides.name ?? 'Rafi',
    classYear: overrides.classYear ?? 'HSC 26',
    group: overrides.group ?? 'Science',
    text: overrides.text ?? 'Hello',
    createdAt: overrides.createdAt ?? '2026-12-22T10:00:00.000Z',
    reactionCounts: overrides.reactionCounts ?? { '👍': 0, '❤️': 0, '😂': 0, '😮': 0, '😢': 0 },
    totalReactions: overrides.totalReactions ?? 0,
    myReaction: overrides.myReaction ?? null,
  };
}

test('pickTopComment returns null when no comment has reactions', () => {
  const result = pickTopComment([
    makeComment({ id: 'c1', totalReactions: 0 }),
    makeComment({ id: 'c2', totalReactions: 0 }),
  ]);
  assert.equal(result, null);
});

test('pickTopComment selects comment with most reactions and breaks ties by earliest timestamp', () => {
  const earlierTie = makeComment({
    id: 'c2',
    name: 'Nusrat',
    totalReactions: 5,
    createdAt: '2026-12-22T09:00:00.000Z',
  });
  const laterTie = makeComment({
    id: 'c3',
    name: 'Tamim',
    totalReactions: 5,
    createdAt: '2026-12-22T11:00:00.000Z',
  });
  const lower = makeComment({ id: 'c1', totalReactions: 2 });

  const winner = pickTopComment([laterTie, lower, earlierTie]);
  assert.equal(winner?.id, 'c2');
  assert.equal(winner?.name, 'Nusrat');
});
