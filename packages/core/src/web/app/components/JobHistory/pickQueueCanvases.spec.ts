import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { eventEmitter } from '@core/app/contexts/DialogContext';

import { pickQueueCanvases } from './pickQueueCanvases';

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: jest.fn(),
  isIdExist: jest.fn(),
  popDialogById: jest.fn(),
}));
jest.mock('./QueueCanvasPicker', () => () => null);

const choices = {
  activeCanvasId: 'one',
  canvases: [{ eligible: true, id: 'one', name: 'Front' }],
  machineName: 'Bench',
};

beforeEach(() => jest.clearAllMocks());

it.each(['abort', 'clear'])('cancels a pending selection once on %s', async (reason) => {
  const controller = new AbortController();
  const result = pickQueueCanvases({ ...choices, signal: controller.signal });

  if (reason === 'clear') eventEmitter.emit('CLEAR_ALL_DIALOG_COMPONENTS');
  else controller.abort();

  await expect(result).resolves.toBeNull();
  controller.abort();
  eventEmitter.emit('CLEAR_ALL_DIALOG_COMPONENTS');
  expect(popDialogById).toHaveBeenCalledTimes(1);
});

it('does not create a second picker or open one after the parent has closed', async () => {
  const controller = new AbortController();
  const props = { ...choices, signal: controller.signal };

  jest.mocked(isIdExist).mockReturnValueOnce(true);
  await expect(pickQueueCanvases(props)).resolves.toBeNull();
  controller.abort();
  await expect(pickQueueCanvases(props)).resolves.toBeNull();
  expect(addDialogComponent).not.toHaveBeenCalled();
});
