import type { ElementSearchKeywords } from './types';

/**
 * Elements search keywords for German (de): the words a German-speaking user would type to find
 * the built-in icons, keyed by SearchMap key (element-panel-constants.tsx), for example
 * `flower: ['…', '…']`. One to three everyday words per key, NFC, lower-case; one word belongs to one
 * key only. Empty until translated; see zh-tw.ts for a filled table, and run
 * elementSearchKeywords.spec.ts after editing.
 */
const keywords: ElementSearchKeywords = {};

export default keywords;
