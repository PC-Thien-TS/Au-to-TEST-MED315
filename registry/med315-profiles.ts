import type { TestEnvironment } from './med315-test-registry.ts';

export interface Med315ProfileDefinition {
  id: string;
  name: string;
  roles: readonly string[];
  environments: readonly TestEnvironment[];
  credentialRefs: {
    username: readonly string[];
    password: readonly string[];
    company: readonly string[];
  };
  status: 'ACTIVE' | 'DISABLED';
}

const profiles: readonly Med315ProfileDefinition[] = Object.freeze([Object.freeze({
  id: 'DEFAULT',
  name: 'Default Smoke Account',
  roles: Object.freeze(['MED315_USER']),
  environments: Object.freeze(['QA', 'STAGING', 'PRODUCTION'] as const),
  credentialRefs: Object.freeze({
    username: Object.freeze(['MED315_USERNAME', 'MED315_USER', 'API_USER']),
    password: Object.freeze(['MED315_PASSWORD', 'MED315_PASS', 'API_PASS']),
    company: Object.freeze(['MED315_COMPANY'])
  }),
  status: 'ACTIVE'
})]);

export function validateProfileCatalog(definitions: readonly Med315ProfileDefinition[]): void {
  const ids = new Set<string>();
  for (const profile of definitions) {
    if (!profile.id || ids.has(profile.id)) throw new Error(`Invalid or duplicate profile ID: ${profile.id}`);
    ids.add(profile.id);
    if (!profile.roles.length || !profile.environments.length) throw new Error(`Profile '${profile.id}' requires roles and environments.`);
    if (!['ACTIVE', 'DISABLED'].includes(profile.status)) throw new Error(`Profile '${profile.id}' has an invalid status.`);
  }
}

validateProfileCatalog(profiles);
export function getAllProfiles(): readonly Med315ProfileDefinition[] { return profiles; }
export function getProfileById(id: string): Med315ProfileDefinition | undefined { return profiles.find(profile => profile.id === id); }
