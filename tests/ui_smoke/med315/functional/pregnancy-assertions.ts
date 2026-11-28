import { expect } from '@playwright/test';

export function normalizeServiceName(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .toLowerCase();
}

export function uniqueNormalizedNames(values: unknown[]): string[] {
  return [...new Set(values.map(normalizeServiceName).filter(Boolean))].sort();
}

export function expectRecommendationSet(actual: unknown[], expected: unknown[]): void {
  expect(uniqueNormalizedNames(actual)).toEqual(uniqueNormalizedNames(expected));
}

export function expectNoDuplicateRecommendation(actual: unknown[]): void {
  const normalized = actual.map(normalizeServiceName).filter(Boolean);
  expect(new Set(normalized).size, 'Doctor recommendations must not contain duplicates').toBe(normalized.length);
}

export function expectNoExpiredRecommendation(items: Array<Record<string, unknown>>): void {
  const expired = items.filter((item) => Boolean(item.isquahan));
  expect(expired, 'Expired services must not be recommended').toEqual([]);
}

export function expectVisible(actual: unknown[], expected: unknown[]): void {
  const actualSet = new Set(uniqueNormalizedNames(actual));
  for (const name of uniqueNormalizedNames(expected)) expect(actualSet.has(name), `Missing service: ${name}`).toBeTruthy();
}

export function expectHidden(actual: unknown[], hidden: unknown[]): void {
  const actualSet = new Set(uniqueNormalizedNames(actual));
  for (const name of uniqueNormalizedNames(hidden)) expect(actualSet.has(name), `Unexpected service: ${name}`).toBeFalsy();
}
