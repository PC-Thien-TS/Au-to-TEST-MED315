import { getAllTests } from '../../../registry/med315-test-registry.ts';
import { getAllProfiles } from '../../../registry/med315-profiles.ts';
import { getBranchCatalog, loadExecutionEnvironment } from '../../../registry/med315-execution-context.ts';
import type { BranchMetadata, ProfileMetadata, RegistryTestMetadata } from './types.ts';

export function getControlCenterMetadata(): readonly RegistryTestMetadata[] {
  return getAllTests().map(test => ({
    id: test.id,
    name: test.name,
    description: test.description,
    module: test.module,
    suite: test.suite,
    environments: [...test.environments],
    status: test.status,
    parameters: structuredClone(test.parameters),
    readOnly: test.execution.readOnly,
    roles: [...test.roles]
  }));
}

export function getProfileMetadata(): readonly ProfileMetadata[] {
  return getAllProfiles().map(({ id, name, roles, environments, status }) => ({ id, name, roles: [...roles], environments: [...environments], status }));
}

export function getBranchMetadata(): readonly BranchMetadata[] {
  return getBranchCatalog(loadExecutionEnvironment()).map(({ id, name, environments, status, clusterId, specialty, tags }) => ({
    id, name, environments: [...environments], status,
    ...(clusterId ? { clusterId } : {}),
    ...(specialty ? { specialty } : {}),
    ...(tags ? { tags: [...tags] } : {})
  }));
}
