import { describe, it, expect } from './runner.js';
import {
  harmonic, prisonersSuccessProbability, isExactFormula, naiveSuccessProbability,
  asymptoticSuccessProbability, cooperationThreshold, formatProbability, formatInt,
  binomialSigma,
} from '../src/core/math-utils.js';

describe('core/math-utils: эталоны', () => {
  it('harmonic(50) = 4.499205338329423', () => {
    expect(harmonic(50)).toBeCloseTo(4.499205338329423, 9);
  });

  it('harmonic(100) = 5.187377517639621', () => {
    expect(harmonic(100)).toBeCloseTo(5.187377517639621, 9);
  });

  it('prisonersSuccessProbability(100, 50) = 0.3118278206898048', () => {
    expect(prisonersSuccessProbability(100, 50)).toBeCloseTo(0.3118278206898048, 9);
  });

  it('prisonersSuccessProbability(10, 5) = 0.3543650793650794', () => {
    expect(prisonersSuccessProbability(10, 5)).toBeCloseTo(0.3543650793650794, 9);
  });

  it('prisonersSuccessProbability(20, 10) = 0.3312285968245721', () => {
    expect(prisonersSuccessProbability(20, 10)).toBeCloseTo(0.3312285968245721, 9);
  });

  it('prisonersSuccessProbability(4, 2) = 0.4166666666666667', () => {
    expect(prisonersSuccessProbability(4, 2)).toBeCloseTo(0.4166666666666667, 9);
  });

  it('prisonersSuccessProbability(100, 100) = 1.0', () => {
    expect(prisonersSuccessProbability(100, 100)).toBeCloseTo(1.0, 9);
  });

  it('naiveSuccessProbability(100, 50) = 7.888609052210118e-31', () => {
    expect(naiveSuccessProbability(100, 50)).toBeCloseTo(7.888609052210118e-31, 9);
  });

  it('naiveSuccessProbability(100, 70) = 3.2344765096247375e-16', () => {
    expect(naiveSuccessProbability(100, 70)).toBeCloseTo(3.2344765096247375e-16, 9);
  });

  it('asymptoticSuccessProbability(0.5) = 0.3068528194400547', () => {
    expect(asymptoticSuccessProbability(0.5)).toBeCloseTo(0.3068528194400547, 9);
  });

  it('asymptoticSuccessProbability(1.0) = 1.0', () => {
    expect(asymptoticSuccessProbability(1.0)).toBeCloseTo(1.0, 9);
  });

  it('cooperationThreshold({T:5,R:3,P:1,S:0}) = 0.5', () => {
    expect(cooperationThreshold({ T: 5, R: 3, P: 1, S: 0 })).toBeCloseTo(0.5, 9);
  });

  it('isExactFormula: точна при k ≥ n/2, оценка иначе', () => {
    expect(isExactFormula(100, 50)).toBe(true);
    expect(isExactFormula(100, 49)).toBe(false);
  });
});

describe('core/math-utils: форматирование', () => {
  it('formatProbability(0.311828) = "31.183 %"', () => {
    expect(formatProbability(0.311828)).toBe('31.183 %');
  });

  it('formatProbability переходит на научную нотацию ниже 1e-4', () => {
    const result = formatProbability(7.888609052210118e-31);
    expect(result).toBe('7.89 · 10⁻³¹');
  });

  it('formatInt(1234567) = "1 234 567"', () => {
    expect(formatInt(1234567)).toBe('1 234 567');
  });

  it('binomialSigma(p, m) = √(p(1−p)/m)', () => {
    expect(binomialSigma(0.5, 10000)).toBeCloseTo(0.005, 3);
  });
});
