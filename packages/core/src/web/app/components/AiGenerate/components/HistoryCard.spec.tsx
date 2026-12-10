import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

const mockImportAiImage = jest.fn();
const mockOpenMessage = jest.fn();

jest.mock('@core/app/svgedit/operations/import/importAiImage', () => ({
  importAiImage: (...args: any[]) => mockImportAiImage(...args),
}));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: any[]) => mockOpenMessage(...args) },
  MessageLevel: { ERROR: 2 },
}));
jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));
jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => false }));
jest.mock('../hooks/useAiConfigQuery', () => ({ useAiConfigQuery: () => ({ data: { styles: [] } }) }));
jest.mock('./ImageCard', () => ({ isImporting, onImport, url }: any) => (
  <button onClick={() => onImport(url)}>{isImporting ? 'importing' : `import ${url}`}</button>
));

import HistoryCard from './HistoryCard';
import { useAiGenerateStore } from '../useAiGenerateStore';

const item = {
  aspect_ratio: '1:1',
  created_at: '2026-01-01T00:00:00Z',
  prompt_data: { inputs: {}, style: 'customize' },
  result_urls: ['url-1'],
  size: '1K',
  state: 'success',
  uuid: 'uuid-1',
} as any;

describe('HistoryCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('shows an error message and clears the importing state when the import fails', async () => {
    mockImportAiImage.mockRejectedValue(new Error('Request failed with status code 403'));

    const { getByText } = render(<HistoryCard item={item} onImport={jest.fn()} />);

    fireEvent.click(getByText('import url-1'));

    await waitFor(() =>
      expect(mockOpenMessage).toHaveBeenCalledWith({
        content:
          "Couldn't download this image. Check your connection and try again. Generated images are kept for 3 days.",
        key: 'ai-import-failed',
        level: 2,
      }),
    );
    expect(getByText('import url-1')).toBeInTheDocument();
  });

  it('shows no message when the import succeeds', async () => {
    mockImportAiImage.mockResolvedValue(undefined);

    const { getByText } = render(<HistoryCard item={item} onImport={jest.fn()} />);

    fireEvent.click(getByText('import url-1'));

    await waitFor(() => expect(getByText('import url-1')).toBeInTheDocument());
    expect(mockImportAiImage).toHaveBeenCalledWith('url-1');
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  it('Reuse settings restores the inputs and asks to focus the style selector', () => {
    const onImport = jest.fn();
    const { styleFocusRequest } = useAiGenerateStore.getState();
    const { getByRole } = render(<HistoryCard item={item} onImport={onImport} />);

    fireEvent.click(getByRole('button', { name: 'Reuse settings' }));
    expect(onImport).toHaveBeenCalledWith(item);
    expect(useAiGenerateStore.getState().styleFocusRequest).toBe(styleFocusRequest + 1);
  });
});
