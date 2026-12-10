import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

const mockImportAiImage = jest.fn();
const mockOpenMessage = jest.fn();
const mockIsMobile = jest.fn();

jest.mock('@core/app/svgedit/operations/import/importAiImage', () => ({
  importAiImage: (...args: any[]) => mockImportAiImage(...args),
}));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: any[]) => mockOpenMessage(...args) },
  MessageLevel: { ERROR: 2 },
}));
jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));
jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => mockIsMobile() }));
jest.mock('./LoadingState', () => ({ LoadingState: () => <div>loading</div> }));
jest.mock('./ErrorState', () => ({ ErrorState: () => <div>error</div> }));
jest.mock('../ImageCard', () => ({ onImport, url }: any) => (
  <button onClick={() => onImport(url)}>import {url}</button>
));

import { useAiGenerateStore } from '../../useAiGenerateStore';

import ImageResults from './index';

const detail =
  "Couldn't download this image. Check your connection and try again. Generated images are kept for 3 days.";

describe('ImageResults', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockIsMobile.mockReturnValue(false);
  });

  it('shows the localized detail instead of the raw error when an import fails', async () => {
    mockImportAiImage.mockRejectedValue(new Error('Request failed with status code 403'));

    const { getByText, queryByText } = render(
      <ImageResults errorMessage={null} generatedImages={['url-1']} generationStatus="success" />,
    );

    fireEvent.click(getByText('import url-1'));

    await waitFor(() => expect(getByText(detail)).toBeInTheDocument());
    expect(getByText('Import Failed')).toBeInTheDocument();
    expect(queryByText('Request failed with status code 403')).not.toBeInTheDocument();
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  it('also shows a message on mobile, where the drawer closes on import', async () => {
    mockIsMobile.mockReturnValue(true);
    mockImportAiImage.mockRejectedValue(new Error('boom'));

    const { getByText } = render(
      <ImageResults errorMessage={null} generatedImages={['url-1']} generationStatus="success" />,
    );

    fireEvent.click(getByText('import url-1'));

    await waitFor(() =>
      expect(mockOpenMessage).toHaveBeenCalledWith({ content: detail, key: 'ai-import-failed', level: 2 }),
    );
  });

  it('shows no error when the import succeeds', async () => {
    mockImportAiImage.mockResolvedValue(undefined);

    const { getByText, queryByText } = render(
      <ImageResults errorMessage={null} generatedImages={['url-1']} generationStatus="success" />,
    );

    fireEvent.click(getByText('import url-1'));

    await waitFor(() => expect(mockImportAiImage).toHaveBeenCalledWith('url-1'));
    expect(queryByText(detail)).not.toBeInTheDocument();
  });

  it('focuses the Results heading once when opened from "View results"', async () => {
    useAiGenerateStore.setState({ focusResultsOnOpen: true });

    const { getByRole } = render(
      <ImageResults errorMessage={null} generatedImages={['url-1']} generationStatus="success" />,
    );
    const heading = getByRole('heading', { name: 'Results' });

    await waitFor(() => expect(useAiGenerateStore.getState().focusResultsOnOpen).toBe(false));
    expect(heading).toHaveFocus();
    expect(heading).toHaveAttribute('tabindex', '-1');
  });

  it('leaves focus alone when opened normally', async () => {
    useAiGenerateStore.setState({ focusResultsOnOpen: false });

    const { getByRole } = render(
      <ImageResults errorMessage={null} generatedImages={['url-1']} generationStatus="success" />,
    );

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getByRole('heading', { name: 'Results' })).not.toHaveFocus();
  });
});
