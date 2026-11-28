import { test, expect } from '../shared/test';
import { assertPregnancyMutationAllowed } from './pregnancy-api';
import {
  expectHidden,
  expectNoDuplicateRecommendation,
  expectRecommendationSet,
  expectVisible,
  normalizeServiceName
} from './pregnancy-assertions';

test('pregnancy mutations fail closed outside exact QA/STAGING hosts', () => {
  expect(() => assertPregnancyMutationAllowed('https://devmeta.315healthcare.com')).not.toThrow();
  expect(() => assertPregnancyMutationAllowed('https://phongkham-stag.315healthcare.com')).not.toThrow();
  expect(() => assertPregnancyMutationAllowed('https://phongkham.315healthcare.com')).toThrow(/blocked outside QA\/STAGING/);
  expect(() => assertPregnancyMutationAllowed('https://devmeta.315healthcare.com.evil.example')).toThrow(/blocked outside QA\/STAGING/);
  expect(() => assertPregnancyMutationAllowed('invalid-url')).toThrow(/blocked outside QA\/STAGING/);
});

test('recommendation assertions normalize names and enforce an exact unique set', () => {
  expect(normalizeServiceName('  Siêu âm – đo độ mờ da gáy ')).toBe('sieu am do do mo da gay');
  expectVisible(['Dịch vụ A', 'Dịch vụ B'], ['dịch-vụ a']);
  expectHidden(['Dịch vụ A'], ['Dịch vụ B']);
  expectNoDuplicateRecommendation(['Dịch vụ A', 'Dịch vụ B']);
  expectRecommendationSet(['Dịch vụ B', 'Dịch vụ A'], ['dịch vụ a', 'dịch-vụ-b']);
  expect(() => expectRecommendationSet(['Dịch vụ A', 'Unexpected'], ['Dịch vụ A'])).toThrow();
  expect(() => expectNoDuplicateRecommendation(['Dịch vụ A', 'dịch-vụ-a'])).toThrow();
});
