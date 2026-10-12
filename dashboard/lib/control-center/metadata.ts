import { getAllTests } from '../../../registry/med315-test-registry.ts';
import type { RegistryTestMetadata } from './types.ts';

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
    readOnly: test.execution.readOnly
  }));
}
