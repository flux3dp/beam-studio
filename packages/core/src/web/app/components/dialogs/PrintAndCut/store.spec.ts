import { usePrintAndCutStore } from './store';

// layout reads the DOM only through these two
jest.mock('./utils/measure', () => ({
  getPathBBox: () => ({ height: 120, width: 120, x: -10, y: -10 }),
}));
jest.mock('./utils/contourElements', () => ({ getContourLayerBBox: () => null }));

const contents = {
  printingContentsBBox: { height: 100, width: 100, x: 0, y: 0 },
  printingContentsElements: [],
} as any;

const exported = () => {
  usePrintAndCutStore.getState().init(contents);
  usePrintAndCutStore.getState().setContourPathD('M0 0', 2);
  usePrintAndCutStore.getState().setPdfExported(true);
};

describe('test usePrintAndCutStore pdfExported', () => {
  it('starts false on a fresh run', () => {
    usePrintAndCutStore.getState().setPdfExported(true);
    usePrintAndCutStore.getState().init(contents);

    expect(usePrintAndCutStore.getState().pdfExported).toBe(false);
  });

  it('is cleared by changes to what the PDF shows', () => {
    const changes: Array<() => void> = [
      () => usePrintAndCutStore.getState().setPaperKey('a4'),
      () => usePrintAndCutStore.getState().setOrientation('landscape'),
      () => usePrintAndCutStore.getState().setGrid({ gridColumns: 2 }),
      () => usePrintAndCutStore.getState().setGrid({ gridGapMm: 5 }),
      () => usePrintAndCutStore.getState().setWhiteMarkBase(false),
      () => usePrintAndCutStore.getState().setContourPathD('M1 1', 2),
      () => usePrintAndCutStore.getState().setContourSource('layer'),
    ];

    changes.forEach((change) => {
      exported();
      change();
      expect(usePrintAndCutStore.getState().pdfExported).toBe(false);
    });
  });

  it('survives writes of the values already there and step navigation', () => {
    exported();

    const { setContourPathD, setGrid, setPaperKey, setStep, setWhiteMarkBase } = usePrintAndCutStore.getState();

    // setup re-traces the same path on every entry
    setStep('setup');
    setContourPathD('M0 0', 2);
    setGrid({ gridColumns: 1 });
    setPaperKey('fit');
    setWhiteMarkBase(true);
    setStep('export');

    expect(usePrintAndCutStore.getState().pdfExported).toBe(true);
  });
});
