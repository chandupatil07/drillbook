import { describe, expect, it } from 'vitest';
import { assessRunbook, READY_AT, stepConfidence } from '../src/domain/confidence.js';
import { fingerprintStep } from '../src/domain/fingerprint.js';

const now = Date.UTC(2026, 0, 1);
const daysAgo = (n) => new Date(now - n * 86_400_000);
const evidence = (outcome, age = 0, extra = {}) => ({ fingerprint: 'a', kind: 'drill', outcome, note: '', at: daysAgo(age), ...extra });
const options = { halfLifeDays: 30, now };
const step = (fingerprint, critical = false) => ({ key: fingerprint, fingerprint, critical });
const assess = (steps, items) => assessRunbook({ steps, evidence: items, halfLifeDays: 30, now });

describe('stepConfidence', () => {
  it('is zero without evidence and ignores skipped steps', () => {
    expect(stepConfidence([], options)).toBe(0);
    expect(stepConfidence([evidence('skipped')], options)).toBe(0);
  });

  it('grows with repeated success but never reaches certainty', () => {
    const once = stepConfidence([evidence('worked')], options);
    const thrice = stepConfidence([evidence('worked'), evidence('worked'), evidence('worked')], options);
    expect(once).toBeCloseTo(1 / 1.35);
    expect(thrice).toBeGreaterThan(once);
    expect(thrice).toBeLessThan(1);
  });

  it('gives evidence half its weight after one half-life', () => {
    expect(stepConfidence([evidence('worked', 30)], options)).toBeCloseTo(0.5 / 0.85);
  });

  it('ranks worked > workaround > failed, and incidents above drills', () => {
    const score = (o, extra) => stepConfidence([evidence(o, 0, extra)], options);
    expect(score('worked')).toBeGreaterThan(score('workaround'));
    expect(score('workaround')).toBeGreaterThan(score('failed'));
    expect(score('worked', { kind: 'incident' })).toBeGreaterThan(score('worked'));
  });
});

describe('assessRunbook', () => {
  it('reports untested when there is no evidence', () => {
    expect(assess([step('a')], [])).toMatchObject({ score: 0, status: 'untested', daysUntilStale: 0 });
  });

  it('drags the score down when one critical step fails', () => {
    const items = [evidence('worked'), evidence('failed', 0, { fingerprint: 'b' })];
    const failedCritical = assess([step('a'), step('b', true)], items);
    const failedMinor = assess([step('a', true), step('b')], items);
    expect(failedCritical.score).toBeLessThan(failedMinor.score);
    expect(failedCritical.status).toBe('risk');
  });

  it('ignores evidence for an older wording of a step', () => {
    expect(assess([step('new')], [evidence('worked')]).status).toBe('untested');
  });

  it('closes an open issue once a later attempt works', () => {
    const failed = evidence('failed', 5, { note: 'flag renamed' });
    expect(assess([step('a')], [failed]).steps[0].openIssue.note).toBe('flag renamed');
    expect(assess([step('a')], [failed, evidence('worked', 1)]).openIssues).toBe(0);
  });

  it('predicts the exact day the score falls below ready, and only ever falls', () => {
    const items = [evidence('worked'), evidence('worked'), evidence('worked')];
    const result = assess([step('a', true)], items);
    const scoreAfter = (days) =>
      assessRunbook({ steps: [step('a', true)], evidence: items, halfLifeDays: 30, now: now + days * 86_400_000 }).score;
    expect(scoreAfter(result.daysUntilStale)).toBeLessThan(READY_AT);
    expect(scoreAfter(result.daysUntilStale - 1)).toBeGreaterThanOrEqual(READY_AT);
    const scores = result.forecast.map((p) => p.score);
    expect(scores).toEqual(scores.toSorted((a, b) => b - a));
  });
});

describe('fingerprintStep', () => {
  it('ignores title and whitespace, notices command changes', () => {
    const original = fingerprintStep({ title: 'A', instruction: 'Do  it', command: 'run x' });
    expect(fingerprintStep({ title: 'B', instruction: ' Do it ', command: 'run x' })).toBe(original);
    expect(fingerprintStep({ title: 'A', instruction: 'Do it', command: 'run y' })).not.toBe(original);
  });
});
