export const ENVIRONMENTS = ['QA', 'STAGING', 'PRODUCTION'] as const;
export const SUITES = ['Smoke', 'Functional', 'Permission', 'API', 'E2E'] as const;
export const TEST_STATUSES = ['ACTIVE', 'QUARANTINED', 'DISABLED'] as const;
export const RUNNER_TYPES = ['SMART_SMOKE', 'PLAYWRIGHT_FUNCTIONAL', 'PLAYWRIGHT_PERMISSION'] as const;
export const TEST_MODULES = [
  'All',
  'Login',
  'System',
  'Reception',
  'Cashier',
  'Clinic',
  'Warehouse',
  'ClinicalServices',
  'Pharmacy',
  'Vaccine',
  'Lookup',
  'Reports',
  'MasterData',
  'SmsZns',
  'Other',
  'KpiPermission'
] as const;

export type TestEnvironment = typeof ENVIRONMENTS[number];
export type TestSuite = typeof SUITES[number];
export type TestStatus = typeof TEST_STATUSES[number];
export type RunnerType = typeof RUNNER_TYPES[number];
export type TestModule = typeof TEST_MODULES[number];

interface ParameterBase {
  required?: boolean;
  description?: string;
}

export interface StringParameter extends ParameterBase {
  type: 'string';
  default?: string;
}

export interface NumberParameter extends ParameterBase {
  type: 'number';
  default?: number;
  min?: number;
  max?: number;
}

export interface BooleanParameter extends ParameterBase {
  type: 'boolean';
  default?: boolean;
}

export interface SelectParameter extends ParameterBase {
  type: 'select';
  default?: string;
  options: readonly string[];
}

export interface MultiSelectParameter extends ParameterBase {
  type: 'multi-select';
  default?: readonly string[];
  options: readonly string[];
}

export type TestParameter =
  | StringParameter
  | NumberParameter
  | BooleanParameter
  | SelectParameter
  | MultiSelectParameter;

export interface TestDefinition {
  id: string;
  name: string;
  description?: string;
  module: TestModule;
  suite: TestSuite;
  environments: readonly TestEnvironment[];
  roles: readonly string[];
  status: TestStatus;
  execution: {
    readOnly: boolean;
    runnerType: RunnerType;
    runner: {
      module: TestModule;
      specFiles: readonly string[];
    };
  };
  parameters: Readonly<Record<string, TestParameter>>;
}

const smokeSpecs = {
  Login: 'med315/smoke/01-login.spec.ts',
  System: 'med315/smoke/02-system.spec.ts',
  Reception: 'med315/smoke/03-customer-reception.spec.ts',
  Cashier: 'med315/smoke/04-cashier.spec.ts',
  Clinic: 'med315/smoke/05-clinic.spec.ts',
  Warehouse: 'med315/smoke/06-warehouse.spec.ts',
  ClinicalServices: 'med315/smoke/07-clinical-services.spec.ts',
  Pharmacy: 'med315/smoke/08-pharmacy.spec.ts',
  Vaccine: 'med315/smoke/09-vaccine.spec.ts',
  Lookup: 'med315/smoke/10-lookup.spec.ts',
  Reports: 'med315/smoke/11-reports.spec.ts',
  MasterData: 'med315/smoke/12-master-data.spec.ts',
  SmsZns: 'med315/smoke/13-sms-zns.spec.ts',
  Other: 'med315/smoke/14-other.spec.ts'
} as const;

const commonSmokeParameters: Readonly<Record<string, TestParameter>> = {
  workers: {
    type: 'number',
    default: 1,
    min: 1,
    description: 'Number of Playwright workers.'
  },
  retries: {
    type: 'number',
    default: 0,
    min: 0,
    description: 'Number of retries per failed test.'
  },
  headed: {
    type: 'boolean',
    default: false,
    description: 'Run with a visible browser window.'
  }
};

function smokeEntry(module: TestModule, specFiles: readonly string[]): TestDefinition {
  const displayName = module === 'All' ? 'All MED315 smoke modules' : `MED315 ${module} smoke`;
  const registryId = module.replace(/([a-z])([A-Z])/g, '$1-$2').toUpperCase();
  return {
    id: `SMOKE-${registryId}`,
    name: displayName,
    description: module === 'All'
      ? 'Runs all Smart Runner smoke modules.'
      : `Runs the Smart Runner smoke coverage for ${module}.`,
    module,
    suite: 'Smoke',
    environments: [...ENVIRONMENTS],
    roles: ['MED315_USER'],
    status: 'ACTIVE',
    execution: {
      readOnly: true,
      runnerType: 'SMART_SMOKE',
      runner: { module, specFiles: [...specFiles] }
    },
    parameters: commonSmokeParameters
  };
}

const registryDefinitions: TestDefinition[] = [
  smokeEntry('All', Object.values(smokeSpecs)),
  ...Object.entries(smokeSpecs).map(([module, specFile]) =>
    smokeEntry(module as TestModule, [specFile])),
  {
    id: 'PERM-KPI-ACCESS',
    name: 'KPI Permission Access',
    description: 'QA-only KPI tab and forbidden-access validation for one configured permission profile.',
    module: 'KpiPermission',
    suite: 'Permission',
    environments: ['QA'],
    roles: ['CEO','IT_DIRECTOR','GD_CM_NHI','GD_CM_SAN','TONG_QLVH','QLVH_CLUSTER','DOCTOR_LEAD','DOCTOR','CSKH'],
    status: 'ACTIVE',
    execution: { readOnly: true, runnerType: 'PLAYWRIGHT_PERMISSION', runner: { module: 'KpiPermission', specFiles: ['med315/permissions/kpi-access.spec.ts'] } },
    parameters: commonSmokeParameters
  },
  {
    id: 'KPI-PERMISSION-REPORT',
    name: 'KPI Work Performance Report Permission',
    description: 'Dedicated QA-only permission suite for Báo cáo hiệu suất làm việc.',
    module: 'KpiPermission',
    suite: 'Permission',
    environments: ['QA'],
    roles: ['CEO','IT_DIRECTOR','GD_CM_NHI','GD_CM_SAN','TONG_QLVH','QLVH_CLUSTER','DOCTOR_LEAD','DOCTOR','CSKH'],
    status: 'ACTIVE',
    execution: { readOnly: true, runnerType: 'PLAYWRIGHT_PERMISSION', runner: { module: 'KpiPermission', specFiles: ['med315/permissions/kpi-report-permission.spec.ts'] } },
    parameters: commonSmokeParameters
  }
];

function deepFreeze<T>(value: T): Readonly<T> {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

function isOneOf<T extends readonly string[]>(values: T, value: unknown): value is T[number] {
  return typeof value === 'string' && values.includes(value as T[number]);
}

function validateParameter(id: string, name: string, parameter: TestParameter): void {
  if (!parameter || typeof parameter !== 'object') {
    throw new Error(`Registry entry '${id}' parameter '${name}' must be an object.`);
  }
  if (!['string', 'number', 'boolean', 'select', 'multi-select'].includes(parameter.type)) {
    throw new Error(`Registry entry '${id}' parameter '${name}' has unsupported type.`);
  }

  const defaultValue = parameter.default;
  if (parameter.type === 'string' && defaultValue !== undefined && typeof defaultValue !== 'string') {
    throw new Error(`Registry entry '${id}' parameter '${name}' must have a string default.`);
  }
  if (parameter.type === 'number') {
    if (defaultValue !== undefined && typeof defaultValue !== 'number') {
      throw new Error(`Registry entry '${id}' parameter '${name}' must have a number default.`);
    }
    if (parameter.min !== undefined && parameter.max !== undefined && parameter.min > parameter.max) {
      throw new Error(`Registry entry '${id}' parameter '${name}' has min greater than max.`);
    }
    if (typeof defaultValue === 'number' && parameter.min !== undefined && defaultValue < parameter.min) {
      throw new Error(`Registry entry '${id}' parameter '${name}' default is below min.`);
    }
    if (typeof defaultValue === 'number' && parameter.max !== undefined && defaultValue > parameter.max) {
      throw new Error(`Registry entry '${id}' parameter '${name}' default is above max.`);
    }
  }
  if (parameter.type === 'boolean' && defaultValue !== undefined && typeof defaultValue !== 'boolean') {
    throw new Error(`Registry entry '${id}' parameter '${name}' must have a boolean default.`);
  }
  if (parameter.type === 'select' || parameter.type === 'multi-select') {
    if (!Array.isArray(parameter.options) || parameter.options.length === 0 || parameter.options.some(option => !option)) {
      throw new Error(`Registry entry '${id}' parameter '${name}' must define non-empty options.`);
    }
    if (new Set(parameter.options).size !== parameter.options.length) {
      throw new Error(`Registry entry '${id}' parameter '${name}' contains duplicate options.`);
    }
    if (parameter.type === 'select' && defaultValue !== undefined && !parameter.options.includes(defaultValue)) {
      throw new Error(`Registry entry '${id}' parameter '${name}' default must be one of its options.`);
    }
    if (parameter.type === 'multi-select') {
      if (defaultValue !== undefined && !Array.isArray(defaultValue)) {
        throw new Error(`Registry entry '${id}' parameter '${name}' must have an array default.`);
      }
      if (Array.isArray(defaultValue) && defaultValue.some(value => !parameter.options.includes(value))) {
        throw new Error(`Registry entry '${id}' parameter '${name}' default must contain only declared options.`);
      }
    }
  }
}

export function validateTestRegistry(definitions: readonly TestDefinition[]): void {
  const ids = new Set<string>();
  for (const definition of definitions) {
    if (!definition.id?.trim()) throw new Error('Registry entries must have a non-empty ID.');
    if (ids.has(definition.id)) throw new Error(`Duplicate registry test ID: ${definition.id}`);
    ids.add(definition.id);
    if (!isOneOf(TEST_MODULES, definition.module)) throw new Error(`Registry entry '${definition.id}' has unsupported module.`);
    if (!isOneOf(SUITES, definition.suite)) throw new Error(`Registry entry '${definition.id}' has unsupported suite.`);
    if (!isOneOf(TEST_STATUSES, definition.status)) throw new Error(`Registry entry '${definition.id}' has unsupported status.`);
    if (!isOneOf(RUNNER_TYPES, definition.execution?.runnerType)) throw new Error(`Registry entry '${definition.id}' has unsupported runner type.`);
    if (!definition.environments.length || definition.environments.some(value => !isOneOf(ENVIRONMENTS, value))) {
      throw new Error(`Registry entry '${definition.id}' has unsupported environment.`);
    }
    for (const [name, parameter] of Object.entries(definition.parameters ?? {})) {
      validateParameter(definition.id, name, parameter);
    }
  }
}

validateTestRegistry(registryDefinitions);
const registry: readonly TestDefinition[] = deepFreeze(registryDefinitions);

export function getAllTests(): readonly TestDefinition[] {
  return registry;
}

export function getTestById(id: string): TestDefinition | undefined {
  return registry.find(definition => definition.id === id);
}

export function getTestsByModule(module: TestModule): readonly TestDefinition[] {
  return registry.filter(definition => definition.module === module);
}

export function getTestsBySuite(suite: TestSuite): readonly TestDefinition[] {
  return registry.filter(definition => definition.suite === suite);
}

export function getRunnableTests(criteria: {
  environment: TestEnvironment;
  status?: TestStatus;
}): readonly TestDefinition[] {
  const status = criteria.status ?? 'ACTIVE';
  return registry.filter(definition =>
    definition.status === status && definition.environments.includes(criteria.environment));
}
