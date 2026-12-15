/**
 * Security Rules Verification Spec for Q25 Construx Letter
 * Maps the 12 Dirty Dozen adversarial payloads to expected PERMISSION_DENIED outcomes.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Admin Role on Profile Create',
    collectionPath: '/users/staff_uid_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-admin users must only create profiles with role == "staff".',
  },
  {
    id: 2,
    name: 'Role Elevation on Profile Update',
    collectionPath: '/users/staff_uid_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'affectedKeys().hasOnly(["displayName", "updatedAt"]) blocks role mutation.',
  },
  {
    id: 3,
    name: 'Cross-User PII Profile Read',
    collectionPath: '/users/other_uid_2',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'PII read gated strictly by isOwner(userId) || isAdmin().',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Letter Create',
    collectionPath: '/letters/letter_shadow_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'keys().hasOnly(...) rejects unapproved properties like isVerified.',
  },
  {
    id: 5,
    name: 'Owner UID Spoofing on Letter Create',
    collectionPath: '/letters/letter_spoof_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidLetter() mandates data.userId == request.auth.uid.',
  },
  {
    id: 6,
    name: 'Terminal State Modification on Finalized Letter',
    collectionPath: '/letters/letter_final_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-admin updates require existing().status == "draft".',
  },
  {
    id: 7,
    name: 'Unverified Email Admin Spoof',
    collectionPath: '/letters/any_letter',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'isAdmin() and isVerifiedUser() require request.auth.token.email_verified == true.',
  },
  {
    id: 8,
    name: 'Path ID Poisoning (>128 chars or invalid chars)',
    collectionPath: '/letters/invalid$id$with$symbols',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId() restricts IDs to ^[a-zA-Z0-9_\\-]+$ with length <= 128.',
  },
  {
    id: 9,
    name: 'Resource Exhaustion Oversized Subject',
    collectionPath: '/letters/letter_big_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'subject.size() <= 300 enforced in isValidLetter().',
  },
  {
    id: 10,
    name: 'Immutable createdAt Tampering',
    collectionPath: '/letters/letter_draft_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().createdAt == existing().createdAt enforced on update.',
  },
  {
    id: 11,
    name: 'Client Backdated Timestamp Forgery',
    collectionPath: '/templates/tpl_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt == request.time && updatedAt == request.time enforced.',
  },
  {
    id: 12,
    name: 'Reference Counter Decrement Attack',
    collectionPath: '/counters/year_2026',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().lastSeq == existing().lastSeq + 1 prevents counter rollback.',
  },
];
