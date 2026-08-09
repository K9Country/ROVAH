const emailPattern = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const urlPattern = /(?:https?:\/\/|www\.)\S+/i;
const phonePattern = /(?:^|\D)(?:\+?1[.\s-]?)?\(?\d{3}\)?[.\s-]?\d{3}[.\s-]?\d{4}(?:$|\D)/;
const streetAddressPattern = /(?:^|[^a-z0-9])\d{1,6}\s+(?:[a-z0-9.'-]+\s+){0,4}(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|court|ct|circle|cir|parkway|pkwy|place|pl|way|highway|hwy|trail|trl)(?:\b|$)/i;

/**
 * ROVAH conversations stay on-platform. This mirrors the server-side trigger
 * so restricted contact details never reach another participant.
 */
export function containsRestrictedMessageContent(value: string) {
  return emailPattern.test(value)
    || urlPattern.test(value)
    || phonePattern.test(value)
    || streetAddressPattern.test(value);
}
