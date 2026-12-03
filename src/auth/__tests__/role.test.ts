import { describe, expect, it } from 'vitest';

import { WORKSPACE_ROLES, type WorkspaceRole } from '../../api/workspace';
import { ROLE_ACTIONS, roleCan, type RoleAction } from '../role';
import { ROLE_COPY } from '../strings';

const WRITERS: Readonly<Record<WorkspaceRole, boolean>> = {
  owner: true,
  admin: true,
  editor: true,
  viewer: false,
};

/** Saving a model provider's key is the owner's and the admin's alone (PRD-287 US-407). */
const KEY_MANAGERS: Readonly<Record<WorkspaceRole, boolean>> = {
  owner: true,
  admin: true,
  editor: false,
  viewer: false,
};

const MATRIX: Readonly<Record<RoleAction, Readonly<Record<WorkspaceRole, boolean>>>> = {
  chat: WRITERS,
  answer: WRITERS,
  approve: WRITERS,
  pause: WRITERS,
  report: WRITERS,
  manageKeys: KEY_MANAGERS,
};

const CASES: readonly [WorkspaceRole, RoleAction, boolean][] = WORKSPACE_ROLES.flatMap((role) =>
  ROLE_ACTIONS.map((action): [WorkspaceRole, RoleAction, boolean] => [
    role,
    action,
    MATRIX[action][role],
  ]),
);

describe('roleCan (D16, D17)', () => {
  it.each(CASES)('%s may %s: %s', (role, action, allowed) => {
    expect(roleCan(role, action)).toBe(allowed);
  });

  it('covers exactly the six actions', () => {
    expect([...ROLE_ACTIONS]).toEqual([
      'chat',
      'answer',
      'approve',
      'pause',
      'report',
      'manageKeys',
    ]);
  });

  it.each(ROLE_ACTIONS)('offers nothing (%s) before the role is known', (action) => {
    expect(roleCan(null, action)).toBe(false);
    expect(roleCan(undefined, action)).toBe(false);
  });

  it('gives viewers the read-only copy, word for word', () => {
    expect(ROLE_COPY.viewerReadOnly).toBe(
      'Ask your workspace owner for editor access to talk to Auto',
    );
  });
});
