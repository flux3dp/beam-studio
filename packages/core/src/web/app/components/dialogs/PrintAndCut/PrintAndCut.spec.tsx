import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import PrintAndCut from './PrintAndCut';
import { usePrintAndCutStore } from './store';

const mockIsMobile = jest.fn(() => false);

jest.mock(
  '@core/app/widgets/FullWindowPanel/FullWindowPanel',
  () =>
    ({ renderContents, renderMobileContents, renderMobileFixedContent }: any) =>
      mockIsMobile() ? (
        <div>
          <div data-testid="mobile-fixed">{renderMobileFixedContent?.()}</div>
          <div data-testid="mobile-contents">{renderMobileContents?.()}</div>
        </div>
      ) : (
        <div>{renderContents?.()}</div>
      ),
);
jest.mock('@core/app/widgets/FullWindowPanel/BackButton', () => ({ children }: any) => <div>{children}</div>);
jest.mock('@core/app/widgets/FullWindowPanel/Header', () => ({ title }: any) => <div>{title}</div>);
jest.mock('@core/app/widgets/FullWindowPanel/Sider', () => ({ children }: any) => <div>{children}</div>);
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());
jest.mock('./Canvas', () => () => <div>canvas</div>);
jest.mock('./steps/StepSetup', () => () => <div>step setup</div>);
jest.mock('./steps/StepPaper', () => () => <div>step paper</div>);
jest.mock('./steps/StepAlign', () => () => <div>step align</div>);
jest.mock('./steps/StepResume', () => () => <div>step resume</div>);
jest.mock('./utils/generateCutLayer', () => ({ generateAlignedCutLayer: jest.fn() }));
// layout reads the DOM only through these two
jest.mock('./utils/measure', () => ({
  getPathBBox: () => ({ height: 120, width: 120, x: -10, y: -10 }),
}));
jest.mock('./utils/contourElements', () => ({ getContourLayerBBox: () => null }));
jest.mock('@core/app/svgedit/autoAlign/imageContourDetection', () => ({ setPaused: jest.fn() }));

const mockExportPrintAndCutPdf = jest.fn();

jest.mock('./utils/exportPdf', () => ({
  exportPrintAndCutPdf: (...args: any[]) => mockExportPrintAndCutPdf(...args),
}));

const contents = {
  printingContentsBBox: { height: 100, width: 100, x: 0, y: 0 },
  printingContentsElements: [],
} as any;

const getExportButton = () => screen.getByRole('button', { name: /Export PDF/ });
const getNextButton = () => screen.getByRole('button', { name: 'Next' });

describe('test PrintAndCut export step', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsMobile.mockReturnValue(false);
    usePrintAndCutStore.getState().init(contents);
    usePrintAndCutStore.getState().setContourPathD('M0 0', 2);
    usePrintAndCutStore.getState().setStep('export');
  });

  it('makes Export PDF the sole primary action until the PDF is exported', async () => {
    mockExportPrintAndCutPdf.mockResolvedValue(true);
    render(<PrintAndCut onClose={jest.fn()} />);

    expect(getExportButton()).toHaveClass('ant-btn-primary');
    expect(getNextButton()).not.toHaveClass('ant-btn-primary');
    expect(getNextButton()).toBeEnabled();

    await act(async () => {
      fireEvent.click(getExportButton());
    });

    expect(mockExportPrintAndCutPdf).toHaveBeenCalledTimes(1);
    expect(getExportButton()).not.toHaveClass('ant-btn-primary');
    expect(getNextButton()).toHaveClass('ant-btn-primary');
  });

  it('keeps the emphasis when the save is cancelled', async () => {
    mockExportPrintAndCutPdf.mockResolvedValue(false);
    render(<PrintAndCut onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getExportButton());
    });

    expect(getExportButton()).toHaveClass('ant-btn-primary');
    expect(getNextButton()).not.toHaveClass('ant-btn-primary');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the failure and allows a retry', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockExportPrintAndCutPdf.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(true);
    render(<PrintAndCut onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getExportButton());
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Could not export the PDF. Try again.');
    expect(getExportButton()).toHaveClass('ant-btn-primary');

    await act(async () => {
      fireEvent.click(getExportButton());
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(getNextButton()).toHaveClass('ant-btn-primary');
  });

  it('blocks footer navigation and a second export while exporting', async () => {
    let resolveExport: (value: boolean) => void = () => {};

    mockExportPrintAndCutPdf.mockReturnValue(
      new Promise((resolve) => {
        resolveExport = resolve;
      }),
    );
    render(<PrintAndCut onClose={jest.fn()} />);

    act(() => {
      fireEvent.click(getExportButton());
    });

    expect(getNextButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();

    act(() => {
      fireEvent.click(getExportButton());
    });
    expect(mockExportPrintAndCutPdf).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveExport(true);
    });
    expect(getNextButton()).toBeEnabled();
  });

  it('does not finish or unlock a new run when a previous dialog finishes saving', async () => {
    let finish = (_value: boolean) => {};

    mockExportPrintAndCutPdf.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
    );

    const previous = render(<PrintAndCut onClose={jest.fn()} />);

    fireEvent.click(getExportButton());
    previous.unmount();
    usePrintAndCutStore.getState().init({ ...contents, printingContentsElements: [] });
    usePrintAndCutStore.setState({ isProcessing: true, step: 'export' });

    await act(async () => finish(true));

    expect(usePrintAndCutStore.getState()).toMatchObject({ isProcessing: true, pdfExported: false });
  });

  it('keeps the export pending when the sheet changes during the save dialog', async () => {
    mockExportPrintAndCutPdf.mockImplementationOnce(async () => {
      usePrintAndCutStore.getState().setGrid({ gridRows: 2 });

      return true;
    });
    render(<PrintAndCut onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getExportButton());
    });

    expect(getExportButton()).toHaveClass('ant-btn-primary');
    expect(getNextButton()).toBeEnabled();
  });

  it('asks for the export again after a change to the sheet', async () => {
    mockExportPrintAndCutPdf.mockResolvedValue(true);
    render(<PrintAndCut onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(getExportButton());
    });
    expect(getNextButton()).toHaveClass('ant-btn-primary');

    act(() => usePrintAndCutStore.getState().setGrid({ gridRows: 3 }));

    expect(getExportButton()).toHaveClass('ant-btn-primary');
    expect(getNextButton()).not.toHaveClass('ant-btn-primary');
  });
});

describe('test PrintAndCut steps', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsMobile.mockReturnValue(false);
    usePrintAndCutStore.getState().init(contents);
    usePrintAndCutStore.getState().setContourPathD('M0 0', 2);
  });

  it('focuses the step heading on a step change, not on opening', () => {
    render(<PrintAndCut onClose={jest.fn()} />);

    expect(screen.getByRole('heading', { name: 'Cut Paths & Marks' })).not.toHaveFocus();

    fireEvent.click(getNextButton());

    expect(screen.getByText('step paper')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
  });

  it('gives the mobile sheet the canvas, the step and its footer', () => {
    mockIsMobile.mockReturnValue(true);
    render(<PrintAndCut onClose={jest.fn()} />);

    expect(screen.getByTestId('mobile-fixed')).toHaveTextContent('canvas');

    const contents = screen.getByTestId('mobile-contents');

    expect(contents).toHaveTextContent('Step 1 / 4');
    expect(contents).toHaveTextContent('step setup');
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();

    fireEvent.click(getNextButton());
    expect(contents).toHaveTextContent('step paper');
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });

  it('gives the mobile sheet the resume screen', () => {
    mockIsMobile.mockReturnValue(true);
    usePrintAndCutStore.setState({ isResume: true, step: 'resume' });
    render(<PrintAndCut onClose={jest.fn()} />);

    expect(screen.getByTestId('mobile-fixed')).toHaveTextContent('canvas');
    expect(screen.getByTestId('mobile-contents')).toHaveTextContent('step resume');
  });
});
