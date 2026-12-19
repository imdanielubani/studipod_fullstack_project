/**
 * Audit events about a candidate's two-step verification. Each carries `metadata.userId`;
 * none carries a code, a secret or an email address. Users › a profile lists them.
 */
export const TWO_STEP_AUDIT = {
  enabled: 'candidate.account.two_step_enabled',
  disabled: 'candidate.account.two_step_disabled',
  recoveryCodesRegenerated: 'candidate.account.recovery_codes_regenerated',
  recoveryCodeUsed: 'candidate.account.recovery_code_used',
} as const;
