import { describe, expect, it } from 'vitest';
import { QUESTIONS } from './quizzes';

describe('Check My Understanding', () => {
  it('has at least 7 questions', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(7);
  });

  it('gives each question 4 distinct options, exactly one correct answer index, and an explanation', () => {
    const ids = new Set<string>();
    for (const q of QUESTIONS) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(Number.isInteger(q.answer)).toBe(true);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(q.explanation.length).toBeGreaterThan(20);
    }
  });

  it('does not put the correct answer in the same slot for every question', () => {
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBeGreaterThan(1);
  });
});
