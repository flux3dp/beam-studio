import PathPreview from './PathPreview';

jest.mock('@core/app/svgedit/workarea', () => ({ maxY: 900, model: 'fbg1', width: 900 }));
jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/app/actions/beambox/export-funcs', () => ({}));
jest.mock('@core/app/actions/beambox/export-funcs-swiftray', () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/components/common/ZoomBlock', () => ({}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({}));
jest.mock('@core/helpers/addOn/rotary', () => ({}));
jest.mock('@core/helpers/check-device-status', () => ({}));
jest.mock('@core/helpers/device/checkBlockedSerial', () => ({}));
jest.mock('@core/helpers/device/get-device', () => ({}));
jest.mock('@core/helpers/device/get-rotary-ratio', () => ({}));
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/job-origin', () => ({}));
jest.mock('@core/helpers/path-preview/draw-commands', () => ({}));
jest.mock('@core/helpers/path-preview/draw-commands/GcodePreview', () => ({ GcodePreview: jest.fn() }));
jest.mock('@core/helpers/variableText', () => ({}));
jest.mock('@core/implementations/dialog', () => ({}));
jest.mock('./SidePanel', () => ({}));
jest.mock('./ProgressBar', () => ({}));
jest.mock('./Pointable', () => ({}));

test('a BeamGo task is gcode, like every galvo task Swiftray converts', async () => {
  const preview = new PathPreview({} as ConstructorParameters<typeof PathPreview>[0]);

  preview.updateGcodeText = jest.fn();
  preview.updateFcode = jest.fn();
  await preview.updateTaskCode();

  expect(preview.updateGcodeText).toHaveBeenCalledTimes(1);
  expect(preview.updateFcode).not.toHaveBeenCalled();
});
