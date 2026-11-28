import { test, expect } from '../shared/test';
import { med315Config } from '../shared/auth';
import { pregnancyRecommendationPoc } from './pregnancy-case';
import {
  assertPregnancyMutationAllowed,
  findGestationalBlock,
  getChecklistItems,
  getDoctorRecommendations,
  getGestationalAge,
  getPregnancyEpisodes,
  latestActiveEpisode,
  markChecklistItemCompleted,
  resolvePregnancyFixture,
  updateGestationalAge
} from './pregnancy-api';
import {
  expectHidden,
  expectNoDuplicateRecommendation,
  expectNoExpiredRecommendation,
  expectRecommendationSet,
  expectVisible,
  normalizeServiceName
} from './pregnancy-assertions';

function configured(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

function itemName(item: Record<string, unknown>): string {
  return String(item.tenchidinh ?? item.tenChiDinh ?? item.tendichvu ?? item.tenDichVu ?? '');
}

test('6–11 week completed services are removed from doctor recommendations', async ({ request, med315ApiHeaders }) => {
  assertPregnancyMutationAllowed(med315Config.baseUrl);
  const patientCode = configured('MED315_PREG_TEST_PATIENT_CODE');
  const dueDate = configured('MED315_PREG_TEST_DUE_DATE');
  const gestationalAge = configured('MED315_PREG_TEST_GESTATIONAL_AGE');
  test.skip(!patientCode || !dueDate || !gestationalAge,
    'Dedicated fixture requires MED315_PREG_TEST_PATIENT_CODE, MED315_PREG_TEST_DUE_DATE and MED315_PREG_TEST_GESTATIONAL_AGE');

  const fixture = await resolvePregnancyFixture(request, patientCode as string, med315ApiHeaders);
  const currentPregnancy = await getGestationalAge(request, fixture.idbnttc, med315ApiHeaders);
  await updateGestationalAge(request, med315Config.baseUrl, currentPregnancy, {
    dusanh: dueDate,
    tuoithai: gestationalAge
  }, med315ApiHeaders);
  const pregnancyReadBack = await getGestationalAge(request, fixture.idbnttc, med315ApiHeaders);
  expect(String(pregnancyReadBack.dusanh)).toBe(dueDate);
  expect(String(pregnancyReadBack.tuoithai)).toBe(gestationalAge);

  const episodes = await getPregnancyEpisodes(request, fixture.idbn, med315ApiHeaders);
  const episode = latestActiveEpisode(episodes);
  expect(episode?.idgxnt, 'Fixture must have a latest active pregnancy episode; creation contract is not guessed').toBeTruthy();

  const checklist = await getChecklistItems(request, episode?.idgxnt, fixture.idbnttc, med315ApiHeaders);
  const block = findGestationalBlock(checklist, pregnancyRecommendationPoc.blockName);
  expect(block, `Checklist must contain documented block ${pregnancyRecommendationPoc.blockName}`).toBeTruthy();
  const items = Array.isArray(block?.danhSachChiDinh) ? block.danhSachChiDinh : [];
  expect(items.length, '6–11 week checklist structure differs from the documented five services')
    .toBe(pregnancyRecommendationPoc.documentedServiceCount);
  expect(items.every((item: Record<string, unknown>) => Number(item.trangthai ?? 0) === 0),
    'Dedicated fixture must start with all five 6–11 week services pending').toBeTruthy();
  expect(items.every((item: Record<string, unknown>) => normalizeServiceName(itemName(item)).length > 0),
    'Every checklist item must have a service name').toBeTruthy();

  const completed = items.slice(0, pregnancyRecommendationPoc.completedServiceCount);
  for (const item of completed) await markChecklistItemCompleted(request, med315Config.baseUrl, item, med315ApiHeaders);

  const persistedChecklist = await getChecklistItems(request, episode?.idgxnt, fixture.idbnttc, med315ApiHeaders);
  const persistedBlock = findGestationalBlock(persistedChecklist, pregnancyRecommendationPoc.blockName);
  const persistedItems = Array.isArray(persistedBlock?.danhSachChiDinh) ? persistedBlock.danhSachChiDinh : [];
  const completedIds = new Set(completed.map((item: Record<string, unknown>) => String(item.idcheckdt)));
  const persistedCompleted = persistedItems.filter((item: Record<string, unknown>) => Number(item.trangthai) === 1);
  const persistedPending = persistedItems.filter((item: Record<string, unknown>) => Number(item.trangthai ?? 0) === 0);
  expect(new Set(persistedCompleted.map((item: Record<string, unknown>) => String(item.idcheckdt)))).toEqual(completedIds);
  expect(persistedPending).toHaveLength(3);

  const recommendations = await getDoctorRecommendations(request, fixture.idbnttc, med315ApiHeaders);
  const recommendationNames = recommendations.map(itemName);
  const completedNames = persistedCompleted.map(itemName);
  const pendingNames = persistedPending.map(itemName);
  expectHidden(recommendationNames, completedNames);
  expectVisible(recommendationNames, pendingNames);
  expectNoExpiredRecommendation(recommendations);
  expectNoDuplicateRecommendation(recommendationNames);
  expectRecommendationSet(recommendationNames, pendingNames);
});
