import React from 'react';

import { act, render } from '@testing-library/react';

const mockUseIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockUseIsMobile() }));

const mockUseInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  useInnerEngravingActive: () => mockUseInnerEngravingActive(),
}));

import { CanvasMode } from '@core/app/constants/canvasMode';
import { DialogContext } from '@core/app/contexts/DialogContext';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { markFreshDocument, retireFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import { queryRequired } from '@mocks/queryRequired';

import EmptyCanvasHint from './EmptyCanvasHint';
import { useKeyboardShapeHintStore } from './keyboardShapeHintStore';

const hintText = 'Drop a file here, import with Image (I), or add a shape from Elements (E).';

describe('EmptyCanvasHint', () => {
  beforeEach(() => {
    mockUseIsMobile.mockReturnValue(false);
    mockUseInnerEngravingActive.mockReturnValue(false);
    markFreshDocument();
    useCanvasStore.setState({ drawerMode: 'none', mode: CanvasMode.Draw, mouseMode: 'select' });
  });

  it('shows the hint on a fresh 2D document in Select mode, as plain text', () => {
    const { container, getByText } = render(<EmptyCanvasHint />);
    const hint = getByText(hintText);

    expect(hint).toHaveClass('hint');
    expect(hint).not.toHaveAttribute('tabindex');
    expect(hint).not.toHaveAttribute('aria-live');
    expect(container.querySelectorAll('button, a')).toHaveLength(0);
  });

  it('keeps clear of the rulers when they are shown', () => {
    useGlobalPreferenceStore.setState({ show_rulers: true });

    const { getByText, rerender } = render(<EmptyCanvasHint />);

    expect(getByText(hintText)).toHaveClass('with-rulers');

    act(() => useGlobalPreferenceStore.setState({ show_rulers: false }));
    rerender(<EmptyCanvasHint />);
    expect(getByText(hintText)).not.toHaveClass('with-rulers');
  });

  it('steps aside while the keyboard shape hint is drawn and comes back after it', () => {
    const { queryByText } = render(<EmptyCanvasHint />);

    act(() => useKeyboardShapeHintStore.setState({ isShown: true }));
    // out of the accessibility tree too, not only out of sight
    expect(queryByText(hintText)).not.toBeInTheDocument();

    act(() => useKeyboardShapeHintStore.setState({ isShown: false }));
    expect(queryByText(hintText)).toBeInTheDocument();
  });

  it('goes away for good once the document is no longer fresh', () => {
    const { queryByText } = render(<EmptyCanvasHint />);

    act(() => retireFreshDocument());

    expect(queryByText(hintText)).not.toBeInTheDocument();
  });

  it('is not shown at phone widths', () => {
    mockUseIsMobile.mockReturnValue(true);

    const { queryByText } = render(<EmptyCanvasHint />);

    expect(queryByText(hintText)).not.toBeInTheDocument();
  });

  it('is not shown on an inner engraving canvas', () => {
    mockUseInnerEngravingActive.mockReturnValue(true);

    const { queryByText } = render(<EmptyCanvasHint />);

    expect(queryByText(hintText)).not.toBeInTheDocument();
  });

  it.each([
    ['a drawing tool', { mouseMode: 'rect' as const }],
    ['a drawer', { drawerMode: 'ai-generate' as const }],
    ['Path Preview', { mode: CanvasMode.PathPreview }],
    ['Camera Preview', { mouseMode: 'preview' as const }],
    ['Curve Engraving', { mode: CanvasMode.CurveEngraving }],
  ])('hides while %s is active and comes back afterwards', (_, state) => {
    const { queryByText } = render(<EmptyCanvasHint />);

    act(() => useCanvasStore.setState(state));
    expect(queryByText(hintText)).not.toBeInTheDocument();

    act(() => useCanvasStore.setState({ drawerMode: 'none', mode: CanvasMode.Draw, mouseMode: 'select' }));
    expect(queryByText(hintText)).toBeInTheDocument();
  });

  it.each([{ isPreviewMode: true }, { isStarting: true }])(
    'hides under the preview floating bar with the select cursor: %o',
    (state) => {
      const { queryByText } = render(<EmptyCanvasHint />);

      act(() => useCameraPreviewStore.setState(state));
      expect(queryByText(hintText)).not.toBeInTheDocument();

      act(() => useCameraPreviewStore.setState({ isPreviewMode: false, isStarting: false }));
      expect(queryByText(hintText)).toBeInTheDocument();
    },
  );

  describe('with something drawn on the canvas', () => {
    let layer: SVGGElement;
    let previewSvg: SVGSVGElement;

    beforeEach(() => {
      document.body.innerHTML = `
        <svg id="svgroot">
          <svg id="canvasBackground"><svg id="previewSvg"></svg></svg>
          <svg id="svgcontent"><g class="layer"><title>Layer 1</title><filter id="f"></filter></g></svg>
        </svg>`;
      layer = queryRequired<SVGGElement>(document, 'g.layer');
      previewSvg = queryRequired<SVGSVGElement>(document, '#previewSvg');
    });

    afterEach(() => {
      document.body.innerHTML = '';
    });

    it('shows on a document whose layer holds only its title and filter', () => {
      const { queryByText } = render(<EmptyCanvasHint />);

      expect(queryByText(hintText)).toBeInTheDocument();
    });

    it('hides while a preview is drawn into the fresh document and comes back when it is taken away', async () => {
      const { findByText, queryByText } = render(<EmptyCanvasHint />);
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

      await act(async () => {
        layer.appendChild(rect);
      });
      expect(queryByText(hintText)).not.toBeInTheDocument();

      await act(async () => {
        rect.remove();
      });
      expect(await findByText(hintText)).toBeInTheDocument();
    });

    it('hides over a camera preview photo', async () => {
      const { queryByText } = render(<EmptyCanvasHint />);

      await act(async () => {
        previewSvg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'image'));
      });
      expect(queryByText(hintText)).not.toBeInTheDocument();
    });
  });

  it('hides while a tutorial runs', () => {
    const { queryByText } = render(
      <DialogContext value={{ dialogComponents: [{ component: <div />, id: 'NEW_USER_TUTORIAL' }] }}>
        <EmptyCanvasHint />
      </DialogContext>,
    );

    expect(queryByText(hintText)).not.toBeInTheDocument();
  });
});
