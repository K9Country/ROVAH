// Stripe Identity is voluntary. The app never treats this status as a
// prerequisite for browsing, reserving, or hosting.
export const isIdentityVerificationEnabled = true;

export type IdentityVerificationStatus =
  | 'not_started'
  | 'requires_input'
  | 'processing'
  | 'verified'
  | 'canceled'
  | 'redacted';

export const identityStatusCopy: Record<IdentityVerificationStatus, { title: string; detail: string }> = {
  not_started: {
    title: 'Not started',
    detail: 'Optional. You can verify whenever you are ready.',
  },
  requires_input: {
    title: 'More information needed',
    detail: 'Open the secure Stripe form to continue.',
  },
  processing: {
    title: 'Verification in progress',
    detail: 'Stripe is reviewing the information you submitted.',
  },
  verified: {
    title: 'Identity verified',
    detail: 'ROVAH stores only this verification status, never your ID documents.',
  },
  canceled: {
    title: 'Verification canceled',
    detail: 'You can start again whenever you choose.',
  },
  redacted: {
    title: 'Verification expired',
    detail: 'Start a new optional verification if you would like a current status.',
  },
};
