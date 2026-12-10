import { pickRecoveryDraft } from './pickRecoveryDraft';
import type { DraftMeta } from './types';

const draft = (id: string, updatedAt: number) => ({ id, updatedAt }) as DraftMeta;
// newest first, as the store keeps them
const drafts = [draft('newest', 3), draft('middle', 2), draft('oldest', 1)];

describe('pickRecoveryDraft', () => {
  it('prefers the draft this tab’s last document wrote', () => {
    expect(pickRecoveryDraft({ drafts, hintId: 'middle', liveDraftIds: [] })?.id).toBe('middle');
  });

  it('otherwise offers the most recently committed draft', () => {
    expect(pickRecoveryDraft({ drafts, hintId: null, liveDraftIds: [] })?.id).toBe('newest');
    expect(pickRecoveryDraft({ drafts, hintId: 'removed', liveDraftIds: [] })?.id).toBe('newest');
  });

  it('never offers a draft a live editor is writing, hinted or not', () => {
    expect(pickRecoveryDraft({ drafts, hintId: 'middle', liveDraftIds: ['middle', 'newest'] })?.id).toBe('oldest');
    expect(pickRecoveryDraft({ drafts, hintId: null, liveDraftIds: ['newest', 'middle', 'oldest'] })).toBeNull();
  });
});
