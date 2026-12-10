const mockGetPath = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getPath: () => mockGetPath(),
  get isCloudFile() {
    return mockIsCloudFile;
  },
}));

let mockIsCloudFile = false;

import { useDocumentStore } from '@core/app/stores/documentStore';

import { getPreparedJobSource } from './preparedJob';

describe('getPreparedJobSource', () => {
  beforeEach(() => {
    mockIsCloudFile = false;
    mockGetPath.mockReturnValue(null);
    useDocumentStore.setState({ rotary_mode: false });
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer" data-color="#000000"><title>Engrave</title></g>
        <g class="layer" data-color="#ff0000" display="none"><title>Hidden</title></g>
        <g class="layer" data-color="#00ff00"><title>Outline</title></g>
      </svg>`;
  });

  test('binds the processed (visible) layers in panel order', () => {
    expect(getPreparedJobSource('job').layers).toEqual([
      { color: '#000000', name: 'Engrave' },
      { color: '#00ff00', name: 'Outline' },
    ]);
  });

  test('a saved file or cloud file is a stable source; an unsaved document has none', () => {
    expect(getPreparedJobSource('job').sourceKey).toBeUndefined();

    mockGetPath.mockReturnValue('/fake/Coaster.beam');
    expect(getPreparedJobSource('job').sourceKey).toBe('file:/fake/Coaster.beam');

    mockIsCloudFile = true;
    mockGetPath.mockReturnValue('fake-cloud-id');
    expect(getPreparedJobSource('remaining-path')).toMatchObject({
      kind: 'remaining-path',
      sourceKey: 'cloud:fake-cloud-id',
    });
  });

  test('marks a rotary job, and never breaks the send when the document cannot be read', () => {
    useDocumentStore.setState({ rotary_mode: true });
    expect(getPreparedJobSource('job').rotary).toBe(true);

    mockGetPath.mockImplementation(() => {
      throw new Error('not ready');
    });
    expect(() => getPreparedJobSource('job')).not.toThrow();
  });
});
