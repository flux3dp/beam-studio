import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import * as layerConfig from '@core/helpers/layer/layer-config-helper';

import ImageInformation from '.';
import { frameSize, layerDpi, resolution } from './resolution';

const mockMatrix = jest.fn();
const mockExif = jest.fn();

jest.mock('@core/app/svgedit/text/curve/model', () => ({ matrixToCanvas: () => mockMatrix() }));
jest.mock('exifr', () => ({ parse: (...args: unknown[]) => mockExif(...args) }));
jest.mock('@core/app/components/dialogs/image/useCurveHistogram', () => () => 'M128 256v-240');

describe('Image information', () => {
  let elem: SVGImageElement;
  let image: HTMLImageElement;

  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockMatrix.mockReturnValue({ a: 1, b: 0, c: 0, d: 1 });

    const readAttribute = (layer: Element | null | undefined, key: string) => {
      const value = layer?.getAttribute('data-' + key);

      return key === 'module' ? Number(value) : value;
    };

    jest.spyOn(layerConfig, 'getData').mockImplementation(readAttribute as typeof layerConfig.getData);

    document.body.innerHTML = `<svg id="svgcontent"><g class="layer" data-dpi="medium">
      <image width="1016" height="508" data-original-path="/藝術 &amp; photos/sample.jpg" />
    </g></svg>`;
    elem = document.querySelector('image')!;
    elem.setAttribute('origImage', 'blob:photo');
    image = document.createElement('img');
    Object.defineProperties(image, { naturalHeight: { value: 500 }, naturalWidth: { value: 1000 } });
    jest.spyOn(window, 'Image').mockImplementation(() => image);
  });

  afterEach(() => jest.restoreAllMocks());

  test('uses frame axes after rotation and nonuniform scaling, without viewport zoom', () => {
    mockMatrix.mockReturnValue({ a: 0, b: -1, c: 2, d: 0 });

    const mm = frameSize(elem);

    expect(mm).toEqual({ height: 101.6, width: 101.6 });
    expect(resolution({ height: 500, width: 1000 }, mm, 250)).toMatchObject({ min: 125, status: 'low', x: 250 });
    expect(resolution({ height: 500, width: 1000 }, { height: 0, width: 1 }, 250)).toBeNull();
    expect(resolution({ height: 500, width: 1000 }, { height: 50.81, width: 101.6 }, 250)?.status).toBe('low');
  });

  test('shows the placement DPI, updates in place after resize and layer edits, and reads EXIF only on demand', async () => {
    mockExif.mockResolvedValueOnce({ ISO: 200, Make: 'FLUX', MakerNote: new Uint8Array(200) });
    render(<ImageInformation elem={elem} />);

    const row = screen.getByTestId('image-resolution');

    expect(row).toHaveAttribute('data-status', 'unknown');
    fireEvent.load(image);
    expect(row).toHaveTextContent('250 DPI');
    expect(row).toHaveAttribute('data-status', 'ok');
    elem.setAttribute('height', '1016');
    await waitFor(() => expect(row).toHaveAttribute('data-status', 'low'));
    expect(row).toHaveTextContent('125 DPI');
    expect(row).toHaveTextContent('Image resolution may be too low');
    elem.parentElement!.setAttribute('data-dpi', 'low');
    await waitFor(() => expect(row).toHaveAttribute('data-status', 'ok'));
    expect(mockExif).not.toHaveBeenCalled();

    const button = screen.getByRole('button', { name: 'Image information' });

    button.focus();
    fireEvent.click(button);

    const dialog = screen.getByRole('dialog');

    expect(dialog).toHaveTextContent('/藝術 & photos/sample.jpg');
    expect(dialog).toHaveTextContent('1000 × 500 px');
    expect(dialog).toHaveTextContent('250 × 125 DPI');
    expect(await screen.findByText('FLUX')).toBeInTheDocument();
    expect(screen.queryByText('MakerNote')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Brightness histogram' }).querySelector('path')).toHaveAttribute(
      'd',
      'M128 256v-240',
    );
    expect(mockExif).toHaveBeenCalledWith('blob:photo', expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  test('uses a shared use node’s frame, never a 1 × 1 symbol frame, and clears stale resolution on replacement', async () => {
    document.body.innerHTML = `<svg id="svgcontent"><defs><symbol id="shared" data-bitmap="1"><image width="1" height="1" href="blob:source" /></symbol></defs>
      <g class="layer" data-dpi="medium"><use data-bitmap="1" href="#shared" width="508" height="254"/></g></svg>`;
    render(<ImageInformation elem={document.querySelector('use')!} />);
    expect(image.src).toBe('blob:source');
    fireEvent.load(image);
    expect(screen.getByTestId('image-resolution')).toHaveTextContent('500 DPI');
    await act(async () => document.querySelector('image')!.setAttribute('origImage', 'blob:next'));
    expect(screen.getByTestId('image-resolution')).toHaveAttribute('data-status', 'unknown');
    expect(image.src).toBe('blob:next');
  });

  test('never fetches a path or external URL from an imported document', () => {
    elem.setAttribute('origImage', 'https://example.invalid/file.jpg');
    render(<ImageInformation elem={elem} />);
    expect(window.Image).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Image information' }));
    expect(mockExif).not.toHaveBeenCalled();
    expect(screen.getByTestId('image-resolution')).toHaveAttribute('data-status', 'unknown');
  });

  test.each([
    [5, 300],
    [7, 600],
    [8, 96],
  ])('uses the fixed resolution for module %d', (module, dpi) => {
    elem.parentElement!.setAttribute('data-module', String(module));
    expect(layerDpi(elem.parentElement)).toBe(dpi);
  });
});
