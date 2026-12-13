const mockSetPanelType = jest.fn();

jest.mock('@core/app/components/beambox/RightPanel/contexts/RightPanelController', () => ({
  setPanelType: (...args: unknown[]) => mockSetPanelType(...args),
}));

import { PanelType } from './right-panel-types';
import { generateInterfaceTutorial, INTERFACE_TUTORIAL_ID } from './tutorial-constants';

describe('generateInterfaceTutorial', () => {
  it('returns four read-only cards pointing at real controls', () => {
    const { dialogStylesAndContents, id } = generateInterfaceTutorial();

    expect(id).toBe(INTERFACE_TUTORIAL_ID);
    expect(
      dialogStylesAndContents.map(({ highlightElementIds, placement, refElementId, text }) => ({
        highlightElementIds,
        placement,
        refElementId,
        text,
      })),
    ).toEqual([
      {
        highlightElementIds: undefined,
        placement: 'right',
        refElementId: 'left-Photo',
        text: 'Use Image to import artwork, or add text with the Text tool.',
      },
      {
        highlightElementIds: undefined,
        placement: 'left',
        refElementId: 'layerpanel',
        text: 'Put objects that use the same laser settings on one layer.',
      },
      {
        highlightElementIds: undefined,
        placement: 'bottom',
        refElementId: 'topbar-path-preview',
        text: 'Preview shows the 3D result. Choose Paths to check the toolpath and estimated time.',
      },
      {
        highlightElementIds: ['left-Flux101', 'left-Beamy'],
        placement: 'right',
        refElementId: 'left-Flux101',
        text: 'Watch a FLUX 101 lesson or ask Beamy a question.',
      },
    ]);
    // no card changes the document on Next
    expect(dialogStylesAndContents.every(({ callback }) => callback === undefined)).toBe(true);
  });

  it('brings the Layer panel to the front on the layer card only', () => {
    const { dialogStylesAndContents } = generateInterfaceTutorial();

    dialogStylesAndContents.forEach(({ onEnter }) => onEnter?.());
    expect(mockSetPanelType).toHaveBeenCalledTimes(1);
    expect(mockSetPanelType).toHaveBeenCalledWith(PanelType.Layer);
  });
});
