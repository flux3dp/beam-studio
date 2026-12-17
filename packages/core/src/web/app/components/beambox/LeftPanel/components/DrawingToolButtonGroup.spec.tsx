import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { LESSONS } from '@core/app/components/dialogs/Flux101/catalog';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { isParamsLabelDev } from '@core/helpers/is-dev';

const mockSetMouseMode = jest.fn();
const mockLeaveNodeEditing = jest.fn();
const mockInsertDefaultTextAsStl = jest.fn();
let mockInnerEngraving = false;

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({
  leaveNodeEditing: mockLeaveNodeEditing,
  setMouseMode: mockSetMouseMode,
}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  useInnerEngravingActive: () => mockInnerEngraving,
}));
jest.mock(
  '@core/app/svgedit/operations/import/importStl/insertDefaultText',
  () =>
    (...args: unknown[]) =>
      mockInsertDefaultTextAsStl(...args),
);

const mockUseSelectTool = jest.fn();
const mockImportImage = jest.fn();

jest.mock('@core/app/components/dialogs/Flux101', () => ({ showFlux101: jest.fn() }));

let mockCompletedCount = 0;

jest.mock('@core/app/components/dialogs/Flux101/progress', () => ({
  completedCount: () => mockCompletedCount,
  useFlux101Bucket: () => ({}),
}));

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({
  importEditorImage: mockImportImage,
  useSelectTool: mockUseSelectTool,
}));

jest.mock('@core/app/contexts/CanvasContext', () => ({
  CanvasContext: React.createContext({}),
}));

const mockShowPassThrough = jest.fn();

jest.mock('@core/app/components/pass-through', () => ({
  showPassThrough: mockShowPassThrough,
}));

const mockHandlePreviewClick = jest.fn();

jest.mock('@core/helpers/device/camera/previewMode', () => ({
  handlePreviewClick: mockHandlePreviewClick,
}));

let mockObjectListAvailability: { isAvailable: boolean; reason: null | string } = { isAvailable: true, reason: null };

jest.mock('@core/app/components/ObjectList/useObjectListAvailability', () => ({
  useObjectListAvailability: () => mockObjectListAvailability,
}));

const mockToggleDrawerMode = jest.fn();
let mockMouseMode: string | undefined;
let mockDrawerMode = 'none';

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: () => ({
    drawerMode: mockDrawerMode,
    mouseMode: mockMouseMode,
    toggleDrawerMode: mockToggleDrawerMode,
  }),
}));

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: mockClearSelection,
}));

const mockCreateParamsLabel = jest.fn();

jest.mock('@core/app/svgedit/text/paramsLabel', () => ({
  createParamsLabel: mockCreateParamsLabel,
}));

jest.mock('./LeftPanelButtonGroup', () => {
  const MockLeftPanelButtonGroup = ({ id, options, shortcut, touchTarget }: any) => (
    <div data-testid="button-group" data-touch-target={touchTarget} id={id} title={`${options[0].label} (${shortcut})`}>
      {options.map((opt: any) => (
        <button key={opt.id} onClick={opt.onClick} title={opt.label}>
          {opt.label}
        </button>
      ))}
    </div>
  );

  return MockLeftPanelButtonGroup;
});

import DrawingToolButtonGroup from './DrawingToolButtonGroup';

describe('test DrawingToolButtonGroup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
    jest.mocked(isParamsLabelDev).mockReturnValue(false);
    mockInnerEngraving = false;
    mockMouseMode = undefined;
    mockDrawerMode = 'none';
    mockCompletedCount = 0;
    mockObjectListAvailability = { isAvailable: true, reason: null };
  });

  test('the FLUX 101 button names how many lessons are left', () => {
    mockCompletedCount = 3;

    const first = render(<DrawingToolButtonGroup className="flux" />);

    expect(first.container.querySelector('#left-Flux101')).toHaveAttribute(
      'aria-label',
      `FLUX 101 (${LESSONS.length - 3} of ${LESSONS.length} lessons left)`,
    );
    expect(first.container.querySelector('#left-Flux101 [data-course-count]')).toHaveTextContent(
      String(LESSONS.length - 3),
    );
    first.unmount();

    mockCompletedCount = LESSONS.length;

    const { container } = render(<DrawingToolButtonGroup className="flux" />);

    expect(container.querySelector('#left-Flux101')).toHaveAttribute('aria-label', 'FLUX 101');
    expect(container.querySelector('#left-Flux101 [data-course-count]')).toBeNull();
  });

  test('mode tools expose their pressed state, action tools do not', () => {
    mockMouseMode = 'rect';

    const { container } = render(<DrawingToolButtonGroup className="flux" />);

    expect(container.querySelector('#left-Rectangle')).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('#left-Cursor')).toHaveAttribute('aria-pressed', 'false');
    expect(container.querySelector('#left-Pen')).toHaveAttribute('aria-pressed', 'false');
    expect(container.querySelector('#left-Photo')).not.toHaveAttribute('aria-pressed');
    expect(container.querySelector('#left-Element')).not.toHaveAttribute('aria-pressed');
    expect(container.querySelector('#left-Flux101')).not.toHaveAttribute('aria-pressed');
  });

  test('drawer buttons expose their open state as aria-expanded', () => {
    mockMouseMode = 'rect';

    // the group is memoised, so each drawer state gets a fresh render
    const first = render(<DrawingToolButtonGroup className="flux" />);
    let { container } = first;

    expect(container.querySelector('#left-Element')).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('#left-Rectangle')).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('#left-Rectangle')).not.toHaveAttribute('aria-expanded');

    first.unmount();
    mockDrawerMode = 'element-panel';

    const second = render(<DrawingToolButtonGroup className="flux" />);

    ({ container } = second);
    expect(container.querySelector('#left-Element')).toHaveAttribute('aria-expanded', 'true');
    expect(container.querySelector('#left-Element')).toHaveClass('open');
    expect(container.querySelector('#left-AiGenerate')).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('#left-Generator')).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('#left-Beamy')).toHaveAttribute('aria-expanded', 'false');
    // a tool and a drawer can both be on at once
    expect(container.querySelector('#left-Rectangle')).toHaveClass('active');

    second.unmount();
    mockDrawerMode = 'ai-chat';
    ({ container } = render(<DrawingToolButtonGroup className="flux" />));
    expect(container.querySelector('#left-Beamy')).toHaveAttribute('aria-expanded', 'true');
    expect(container.querySelector('#left-Beamy')).toHaveAttribute('aria-label', 'Ask Beamy (AI assistant)');
    expect(container.querySelector('#left-Element')).toHaveAttribute('aria-expanded', 'false');
  });

  test('the 2D rail opts in to touch-tablet targets', () => {
    const eligible = [
      'Preview',
      'ObjectList',
      'Flux101',
      'Beamy',
      'Cursor',
      'Photo',
      'Element',
      'Rectangle',
      'Ellipse',
      'Polygon',
      'Line',
      'Pen',
      'AiGenerate',
      'Generator',
    ];
    const { container, unmount } = render(<DrawingToolButtonGroup className="flux" />);

    eligible.forEach((id) => expect(container.querySelector(`#left-${id}`)).toHaveClass('touchTarget'));
    expect(container.querySelector('#left-Text')).toHaveAttribute('data-touch-target', 'true');
    expect(container.querySelector('.flux')).toHaveClass('touchRail');
    unmount();

    // inner engraving keeps the desktop sizes
    mockInnerEngraving = true;

    const { container: container3D } = render(<DrawingToolButtonGroup className="flux" />);

    expect(container3D.querySelectorAll('.touchTarget')).toHaveLength(0);
    expect(container3D.querySelector('#left-Text')).toHaveAttribute('data-touch-target', 'false');
    expect(container3D.querySelector('.flux')).not.toHaveClass('touchRail');
  });

  test('dividers bracket the drawing tools in 2D only', () => {
    const { container, unmount } = render(<DrawingToolButtonGroup className="flux" />);

    expect(container.querySelectorAll('.groupDivider')).toHaveLength(2);
    expect(container.querySelector('#left-Rectangle')!.previousElementSibling).toHaveClass('groupDivider');
    expect(container.querySelector('#left-Pen')!.nextElementSibling).toHaveClass('groupDivider');
    expect(container.querySelector('#left-Element')!.nextElementSibling).toHaveClass('groupDivider');
    unmount();

    mockInnerEngraving = true;

    const { container: container3D } = render(<DrawingToolButtonGroup className="flux" />);

    expect(container3D.querySelectorAll('.groupDivider')).toHaveLength(0);
  });

  test('should render correctly', () => {
    const { container } = render(<DrawingToolButtonGroup className="flux" />);

    expect(container).toMatchSnapshot();

    fireEvent.click(container.querySelector('#left-Photo')!);
    expect(mockImportImage).toHaveBeenCalledTimes(1);

    // Click the Text option in the button group
    fireEvent.click(container.querySelector('button[title="Text"]')!);
    expect(mockSetMouseMode).toHaveBeenCalledTimes(1);
    expect(mockSetMouseMode).toHaveBeenNthCalledWith(1, 'text');

    // Click the FitText option in the button group
    fireEvent.click(container.querySelector('button[title="Text Box"]')!);
    expect(mockSetMouseMode).toHaveBeenCalledTimes(2);
    expect(mockSetMouseMode).toHaveBeenNthCalledWith(2, 'fit-text');

    fireEvent.click(container.querySelector('#left-Rectangle')!);
    expect(mockSetMouseMode).toHaveBeenCalledTimes(3);
    expect(mockSetMouseMode).toHaveBeenNthCalledWith(3, 'rect');

    fireEvent.click(container.querySelector('#left-Ellipse')!);
    expect(mockSetMouseMode).toHaveBeenCalledTimes(4);
    expect(mockSetMouseMode).toHaveBeenNthCalledWith(4, 'ellipse');

    fireEvent.click(container.querySelector('#left-Polygon')!);
    expect(mockSetMouseMode).toHaveBeenCalledTimes(5);
    expect(mockSetMouseMode).toHaveBeenNthCalledWith(5, 'polygon');

    fireEvent.click(container.querySelector('#left-Line')!);
    expect(mockSetMouseMode).toHaveBeenCalledTimes(6);
    expect(mockSetMouseMode).toHaveBeenNthCalledWith(6, 'line');

    fireEvent.click(container.querySelector('#left-Element')!);
    expect(mockToggleDrawerMode).toHaveBeenCalledTimes(1);
    expect(mockToggleDrawerMode).toHaveBeenNthCalledWith(1, 'element-panel');

    fireEvent.click(container.querySelector('#left-Pen')!);
    expect(mockSetMouseMode).toHaveBeenCalledTimes(7);
    expect(mockSetMouseMode).toHaveBeenNthCalledWith(7, 'path');

    fireEvent.click(container.querySelector('#left-Cursor')!);
    expect(mockUseSelectTool).toHaveBeenCalledTimes(1);

    // every tool that sets a mouse mode leaves node editing first
    expect(mockLeaveNodeEditing).toHaveBeenCalledTimes(7);
  });

  test('a drawing tool leaves node editing, then starts with nothing selected', () => {
    const calls: string[] = [];

    mockLeaveNodeEditing.mockImplementation(() => calls.push('leaveNodeEditing'));
    mockClearSelection.mockImplementation(() => calls.push('clearSelection'));
    mockSetMouseMode.mockImplementation((mode: string) => calls.push(`setMouseMode:${mode}`));

    const { container } = render(<DrawingToolButtonGroup className="flux" />);

    calls.length = 0;
    fireEvent.click(container.querySelector('#left-Rectangle')!);
    expect(calls.slice(-3)).toEqual(['leaveNodeEditing', 'clearSelection', 'setMouseMode:rect']);
  });

  test('Object list sits just above FLUX 101 and toggles its panel with the selection kept', () => {
    const { container, unmount } = render(<DrawingToolButtonGroup className="flux" />);
    const button = container.querySelector('#left-ObjectList')!;

    // after the flexible separator, immediately before the book
    expect(button.previousElementSibling).toHaveClass('separator');
    expect(button.nextElementSibling).toHaveAttribute('id', 'left-Flux101');
    expect(button).toHaveAttribute('aria-label', 'Object List');
    expect(button).toHaveAttribute('aria-expanded', 'false');

    mockClearSelection.mockClear();
    fireEvent.click(button);
    expect(mockToggleDrawerMode).toHaveBeenCalledWith('object-list');
    expect(mockClearSelection).not.toHaveBeenCalled();
    unmount();

    mockDrawerMode = 'object-list';

    const open = render(<DrawingToolButtonGroup className="flux" />);

    expect(open.container.querySelector('#left-ObjectList')).toHaveAttribute('aria-expanded', 'true');
    expect(open.container.querySelector('#left-ObjectList')).toHaveClass('open');
    open.unmount();

    // the 2D-only list has no place in inner engraving
    mockInnerEngraving = true;
    expect(render(<DrawingToolButtonGroup className="flux" />).container.querySelector('#left-ObjectList')).toBeNull();
  });

  test('Object list is unavailable, with its reason, while the guide is open', () => {
    mockObjectListAvailability = { isAvailable: false, reason: 'Object List (unavailable while the guide is open)' };

    const { container } = render(<DrawingToolButtonGroup className="flux" />);
    const button = container.querySelector('#left-ObjectList')!;

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-label', 'Object List (unavailable while the guide is open)');
    fireEvent.click(button);
    expect(mockToggleDrawerMode).not.toHaveBeenCalled();
  });

  test('the Elements button opens its panel with the selection kept, like the E key', () => {
    const { container } = render(<DrawingToolButtonGroup className="flux" />);

    mockClearSelection.mockClear();
    fireEvent.click(container.querySelector('#left-Element')!);
    expect(mockToggleDrawerMode).toHaveBeenCalledWith('element-panel');
    expect(mockClearSelection).not.toHaveBeenCalled();
  });

  test('preview button should render correctly', () => {
    jest.useFakeTimers();

    const { container } = render(<DrawingToolButtonGroup className="flux" />);

    fireEvent.click(container.querySelector('#left-Preview')!);
    expect(mockHandlePreviewClick).toHaveBeenCalledTimes(1);
  });

  test('inserts standard Text and FitText directly in 3D mode', async () => {
    mockInnerEngraving = true;

    const { container } = render(<DrawingToolButtonGroup className="flux" />);

    expect(container.querySelector('[data-testid="button-group"]')).toBeInTheDocument();
    expect(container.querySelector('button[title="Text"]')).toBeInTheDocument();
    expect(container.querySelector('button[title="Text Box"]')).toBeInTheDocument();

    fireEvent.click(container.querySelector('button[title="Text"]')!);
    await Promise.resolve();
    expect(mockInsertDefaultTextAsStl).toHaveBeenCalledWith('text');

    fireEvent.click(container.querySelector('button[title="Text Box"]')!);
    await Promise.resolve();
    expect(mockInsertDefaultTextAsStl).toHaveBeenCalledWith('fit-text');
    expect(mockSetMouseMode).not.toHaveBeenCalledWith('text');
    expect(mockSetMouseMode).not.toHaveBeenCalledWith('fit-text');
  });

  test('should render correctly when in pass through mode', () => {
    const contextValue = { hasPassthroughExtension: true };
    const { container } = render(
      <CanvasContext value={contextValue as any}>
        <DrawingToolButtonGroup className="flux" />
      </CanvasContext>,
    );

    expect(container).toMatchSnapshot();
    expect(mockShowPassThrough).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('#left-PassThrough')!);
    expect(mockShowPassThrough).toHaveBeenCalledTimes(1);
    expect(mockShowPassThrough).toHaveBeenCalledWith(mockUseSelectTool);
  });

  test('should create params label', () => {
    jest.mocked(isParamsLabelDev).mockReturnValue(true);

    const { getByRole } = render(<DrawingToolButtonGroup className="flux" />);

    fireEvent.click(getByRole('button', { name: 'Params Label' }));

    expect(mockCreateParamsLabel).toHaveBeenCalledTimes(1);
    expect(mockCreateParamsLabel).toHaveBeenCalledWith(100, 250);
  });
});
