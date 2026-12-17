import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockSubmit = jest.fn();
const mockCommit = jest.fn();
const mockDisplay = jest.fn();
const mockMessage = jest.fn();
const mockPop = jest.fn();
const mockRotation = jest.fn();

jest.mock('antd', () => ({
  Button: ({
    children,
    disabled,
    onClick,
    type,
  }: {
    children: React.ReactNode;
    disabled?: boolean;
    onClick: () => void;
    type: string;
  }) => {
    if (type === 'primary') mockSubmit.mockImplementation(onClick);

    return (
      <button disabled={disabled} onClick={onClick} type="button">
        {children}
      </button>
    );
  },
  Modal: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => (
    <div>
      {children}
      {footer}
    </div>
  ),
  Segmented: () => null,
}));
jest.mock('@core/app/actions/message-caller', () => ({
  MessageLevel: { ERROR: 'error' },
  openMessage: (...args: unknown[]) => mockMessage(...args),
}));
jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  popById: (id: string) => mockPop(id),
}));
jest.mock('@core/app/svgedit/transform/rotation', () => ({ getRotationAngle: () => mockRotation() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGEditor: () => ({ updateContextPanel: jest.fn() }),
}));
jest.mock('@core/helpers/image-edit', () => ({
  addBatchCommand: (...args: unknown[]) => mockCommit(...args),
  calculateTrapezoidPoints: (corners: number[][], width: number, height: number) =>
    corners.map(([x, y]) => {
      const scale = 1 - (0.5 * x) / (width - 1);

      return [x, (y - height / 2) * scale + height / 2];
    }),
  generateBase64Image: (...args: unknown[]) => mockDisplay(...args),
  getImageAttributes: (elem: SVGElement) => ({ imgUrl: elem.getAttribute('origImage'), shading: true, threshold: 128 }),
  trapezoid: (source: HTMLImageElement, { returnType }: { returnType: string }) => {
    if (returnType === 'base64') return 'blob:trapezoid';

    const canvas = document.createElement('canvas');

    canvas.width = source.width;
    canvas.height = source.height;

    return canvas;
  },
}));

import RotaryWarped from './RotaryWarped';

let image: SVGImageElement;
let source: HTMLImageElement;

beforeEach(() => {
  jest.clearAllMocks();
  mockRotation.mockReturnValue(0);
  mockDisplay.mockResolvedValue('blob:display');
  mockCommit.mockImplementation((_name, node, attrs) => {
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  });
  image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
  image.setAttribute('origImage', 'blob:current');
  image.setAttribute('width', '100');
  image.setAttribute('height', '50');
  image.setAttribute('data-trapezoid', JSON.stringify({ a: 10, b: 20, origImage: 'blob:original' }));
  document.body.append(image);
  URL.createObjectURL = jest.fn(() => 'blob:encoded');
  URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement, value) {
    this.setAttribute('src', value);

    if (!this.onload) return;

    source = this;
    source.width = 100;
    source.height = 50;
  });
  jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob()));
});

afterEach(() => {
  image.remove();
  jest.restoreAllMocks();
});

const load = async () => {
  await act(async () => {
    source.dispatchEvent(new Event('load'));
  });
};

it('reports unreadable original images instead of leaving a pending conversion', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<RotaryWarped elem={image} onClose={jest.fn()} />);
  await act(async () => {
    source.dispatchEvent(new Event('error'));
  });
  expect(mockMessage).toHaveBeenCalled();
  expect(mockCommit).not.toHaveBeenCalled();
});

it('keeps a late image load from restoring the old trapezoid after equalizing diameters', async () => {
  const { container } = render(<RotaryWarped elem={image} onClose={jest.fn()} />);

  fireEvent.change(container.querySelector('#input_a')!, { target: { value: '20' } });
  await load();
  expect(container.querySelectorAll('img')[1].getAttribute('src')).toBe('blob:original');
});

it('releases the progress dialog and temporary URL if display conversion fails', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<RotaryWarped elem={image} onClose={jest.fn()} />);
  await load();
  mockDisplay.mockRejectedValueOnce(new Error('conversion failed'));
  await act(async () => {
    await mockSubmit();
  });
  expect(mockPop).toHaveBeenCalledWith('rotary-warped');
  expect(mockMessage).toHaveBeenCalled();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:encoded');
  expect(mockCommit).not.toHaveBeenCalled();
});

it('does not write back a cancelled conversion', async () => {
  const { unmount } = render(<RotaryWarped elem={image} onClose={jest.fn()} />);

  await load();
  mockDisplay.mockImplementationOnce(async () => {
    unmount();

    return 'blob:late';
  });
  await act(async () => {
    await mockSubmit();
  });
  expect(mockCommit).not.toHaveBeenCalled();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:encoded');
});

it('does not grow a rotated photo after applying the same warp twice', async () => {
  mockRotation.mockReturnValue(Math.PI / 6);

  const first = render(<RotaryWarped elem={image} onClose={jest.fn()} />);

  await load();
  await act(async () => {
    await mockSubmit();
  });

  const size = () => ['x', 'y', 'width', 'height'].map((key) => image.getAttribute(key));
  const warped = size();

  expect(warped.slice(2)).not.toEqual(['100', '50']);
  first.unmount();
  render(<RotaryWarped elem={image} onClose={jest.fn()} />);
  await load();
  await act(async () => {
    await mockSubmit();
  });
  expect(size()).toEqual(warped);
});

it('restores an unwarped photo around its centre when diameters match', async () => {
  image.setAttribute(
    'data-trapezoid',
    JSON.stringify({ a: 10, b: 20, heightRatio: 1.25, origImage: 'blob:original', widthRatio: 2 }),
  );

  const { container } = render(<RotaryWarped elem={image} onClose={jest.fn()} />);

  await load();
  fireEvent.change(container.querySelector('#input_a')!, { target: { value: '20' } });
  await act(async () => {
    await mockSubmit();
  });
  expect(mockCommit).toHaveBeenCalledWith(
    expect.any(String),
    image,
    expect.objectContaining({
      height: 40,
      origImage: 'blob:original',
      width: 50,
      x: 25,
      y: 5,
    }),
  );
});
