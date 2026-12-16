import TutorialConstants from '@core/app/constants/tutorial-constants';

const mockGetNextStepRequirement = jest.fn();

jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: () => mockGetNextStepRequirement(),
}));

const mockGetMouseMode = jest.fn();
const mockSetMouseMode = jest.fn();

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({
  getMouseMode: () => mockGetMouseMode(),
  setMouseMode: (...args: unknown[]) => mockSetMouseMode(...args),
}));

const mockClearPathActions = jest.fn();

jest.mock('@core/app/svgedit/operations/pathActions', () => ({
  clear: (...args: unknown[]) => mockClearPathActions(...args),
}));

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));

import { clickSelect } from './clickSelect';

describe('clickSelect', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetNextStepRequirement.mockReturnValue('');
    mockGetMouseMode.mockReturnValue('rect');
  });

  test('switches to the select tool and clears the selection', () => {
    clickSelect();

    expect(mockSetMouseMode).toHaveBeenCalledWith('select');
    expect(mockClearSelection).toHaveBeenCalledTimes(1);
    expect(mockClearPathActions).not.toHaveBeenCalled();
  });

  test('Esc puts away the ruler without changing the selection', () => {
    mockGetMouseMode.mockReturnValue('measure');
    clickSelect();
    expect(mockSetMouseMode).toHaveBeenCalledWith('select');
    expect(mockClearSelection).not.toHaveBeenCalled();
  });

  test('keeps the selection when asked to', () => {
    clickSelect(false);

    expect(mockSetMouseMode).toHaveBeenCalledWith('select');
    expect(mockClearSelection).not.toHaveBeenCalled();
  });

  test('leaves node editing through pathActions, which puts the nodes away', () => {
    mockGetMouseMode.mockReturnValue('pathedit');

    clickSelect();

    expect(mockClearPathActions).toHaveBeenCalledTimes(1);
    expect(mockSetMouseMode).toHaveBeenCalledWith('select');
    // the nodes have to go before the mode does: pathActions only tidies up while still in pathedit
    expect(mockClearPathActions.mock.invocationCallOrder[0]).toBeLessThan(mockSetMouseMode.mock.invocationCallOrder[0]);
  });

  test('keeps the path that pathActions selects on the way out of node editing', () => {
    mockGetMouseMode.mockReturnValue('pathedit');

    clickSelect();

    expect(mockClearSelection).not.toHaveBeenCalled();
  });

  test.each([TutorialConstants.DRAW_A_CIRCLE, TutorialConstants.DRAW_A_RECT])(
    'does nothing while the tutorial waits on %s',
    (requirement) => {
      mockGetMouseMode.mockReturnValue('pathedit');
      mockGetNextStepRequirement.mockReturnValue(requirement);

      clickSelect();

      expect(mockSetMouseMode).not.toHaveBeenCalled();
      expect(mockClearSelection).not.toHaveBeenCalled();
      expect(mockClearPathActions).not.toHaveBeenCalled();
    },
  );
});
