import { performOffsetAndUnionOperations } from './performOffsetAndUnionOperations';

const mockExecute = jest.fn();
const mockTerminate = jest.fn();

jest.mock('../clipper', () =>
  jest.fn().mockImplementation(() => ({
    addPaths: jest.fn(),
    execute: mockExecute,
    terminate: mockTerminate,
  })),
);
jest.mock('../getClipperLib', () => () => ({
  Clipper: { Area: (path: any[]) => path[0].X, PointInPolygon: () => 1 },
  ClipType: {},
  PolyFillType: {},
  PolyType: {},
}));
jest.mock('./processElementForOffset', () => ({ processElementForOffset: () => ({ success: true }) }));

const outer = [{ X: 100, Y: 0 }];
const inner = [{ X: -50, Y: 0 }];
const another = [{ X: -40, Y: 0 }];
const elements = ['rect', 'rect'].map(() => document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

beforeEach(() => jest.clearAllMocks());

it('finds a missing source even when another one splits into two paths', async () => {
  mockExecute.mockResolvedValueOnce([outer, inner, another]).mockResolvedValueOnce([outer]);
  expect(await performOffsetAndUnionOperations(elements, 'inward', 10, 'round')).toEqual({
    missingInward: [1],
    solutionPaths: [inner, another],
  });
  expect(mockTerminate).toHaveBeenCalledTimes(2);
});

it('reports all collapsed sources even when nothing can be created', async () => {
  mockExecute.mockResolvedValueOnce([]).mockResolvedValueOnce([outer]);
  expect(await performOffsetAndUnionOperations(elements, 'inward', 10, 'round')).toEqual({
    missingInward: [0, 1],
    solutionPaths: [],
  });
});

it('does not flag a union into a single outer contour', async () => {
  mockExecute.mockResolvedValueOnce([outer]).mockResolvedValueOnce([inner]).mockResolvedValueOnce([outer]);
  expect(await performOffsetAndUnionOperations(elements, 'outward', 10, 'round')).toEqual({ solutionPaths: [outer] });
  expect(mockTerminate).toHaveBeenCalledTimes(3);
});
