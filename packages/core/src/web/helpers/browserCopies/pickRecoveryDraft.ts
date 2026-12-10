import type { DraftMeta } from './types';

/**
 * The draft to offer without being asked: the one this tab's last document wrote (the session hint),
 * else the most recently committed draft no live editor is writing. Drafts open elsewhere are never
 * offered unsolicited; they stay in the list for a manual Restore.
 */
export const pickRecoveryDraft = ({
  drafts,
  hintId,
  liveDraftIds,
}: {
  /** Newest first */
  drafts: DraftMeta[];
  hintId: null | string;
  liveDraftIds: string[];
}): DraftMeta | null => {
  const unattended = drafts.filter(({ id }) => !liveDraftIds.includes(id));

  return unattended.find(({ id }) => id === hintId) ?? unattended[0] ?? null;
};
