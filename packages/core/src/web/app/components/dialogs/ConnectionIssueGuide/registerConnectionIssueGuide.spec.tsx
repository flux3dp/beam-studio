const mockAddDialogComponent = jest.fn();
const mockIsIdExist = jest.fn();
const mockPopDialogById = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: (...args: unknown[]) => mockIsIdExist(...args),
  popDialogById: (...args: unknown[]) => mockPopDialogById(...args),
}));

const mockOn = jest.fn();

jest.mock('@core/app/contexts/DialogContext', () => ({
  eventEmitter: { off: jest.fn(), on: (...args) => mockOn(...args) },
}));
jest.mock('./ConnectionIssueGuide', () => () => null);
jest.mock('./resolveConnectionIssueModel', () => ({ resolveConnectionIssueModel: () => 'fbm2' }));

import { registerConnectionIssueGuide } from './registerConnectionIssueGuide';

describe('registerConnectionIssueGuide', () => {
  registerConnectionIssueGuide();

  const [[, show]] = mockOn.mock.calls as [[string, (model?: string) => void]];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('opens the guide for the resolved machine', () => {
    mockIsIdExist.mockReturnValue(false);
    show();

    expect(mockAddDialogComponent).toHaveBeenCalledTimes(1);
    expect(mockAddDialogComponent.mock.calls[0][1].props.model).toBe('fbm2');
  });

  test('asked again without a model, the open guide keeps its step', () => {
    mockIsIdExist.mockReturnValue(true);
    show();

    expect(mockPopDialogById).not.toHaveBeenCalled();
    expect(mockAddDialogComponent).not.toHaveBeenCalled();
  });

  test('an explicit model starts the guide over for that machine', () => {
    mockIsIdExist.mockReturnValue(true);
    show('ado1');

    expect(mockPopDialogById).toHaveBeenCalledWith('connection-issue-guide');
    expect(mockAddDialogComponent.mock.calls[0][1].props.model).toBe('ado1');
  });
});
