import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import { useAiConfigQuery } from '../hooks/useAiConfigQuery';
import { useAiGenerateStore } from '../useAiGenerateStore';

import Header from './Header';

jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));
jest.mock('../hooks/useAiConfigQuery', () => ({ useAiConfigQuery: jest.fn() }));

const mockUseAiConfigQuery = useAiConfigQuery as jest.Mock;
const STYLES = [
  { id: 'customize', modes: ['text-to-image'], tags: ['customize'] },
  { id: 'line-art', modes: ['text-to-image'], tags: ['art'] },
];
const CATEGORIES = [
  { id: 'customize', tags: ['customize'] },
  { id: 'art', tags: ['art'] },
];

const setConfig = (overrides = {}) =>
  mockUseAiConfigQuery.mockReturnValue({
    data: { categories: CATEGORIES, styles: STYLES },
    isError: false,
    isFetching: false,
    ...overrides,
  });

const originalResetForm = useAiGenerateStore.getState().resetForm;
const resetButton = () => screen.getByRole('button', { name: 'Reset form' });

describe('AI Create header', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setConfig();
    useAiGenerateStore.setState({ resetForm: originalResetForm });
    useAiGenerateStore.getState().resetForm();
    useAiGenerateStore.setState({ generationStatus: 'idle', showHistory: false, styleId: 'line-art' });
  });

  test('buttons have accessible names, in the order History, Reset form, Close', () => {
    render(<Header />);

    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);

    expect(names).toEqual(['History', 'Reset form', 'Close panel']);
    expect(screen.getByRole('button', { name: 'History' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('Reset form is disabled while the form is clean', () => {
    render(<Header />);
    expect(resetButton()).toBeDisabled();
  });

  test.each([
    ['config is loading', () => setConfig({ isFetching: true })],
    ['config failed', () => setConfig({ isError: true })],
    ['a generation is running', () => useAiGenerateStore.setState({ generationStatus: 'generating' })],
    ['history is shown', () => useAiGenerateStore.setState({ showHistory: true })],
  ])('Reset form is disabled while %s, even with changes', (_, arrange) => {
    useAiGenerateStore.setState({ maxImages: 3 });
    arrange();
    render(<Header />);
    expect(resetButton()).toBeDisabled();
  });

  test('Cancel in the confirmation keeps the form', async () => {
    const resetForm = jest.fn();

    useAiGenerateStore.setState({ inputFields: { description: 'a cat' }, resetForm });
    render(<Header />);

    fireEvent.click(resetButton());
    expect(await screen.findByText('Reset this form?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByText('Reset this form?')).not.toBeInTheDocument());
    expect(resetForm).not.toHaveBeenCalled();
    expect(useAiGenerateStore.getState().inputFields).toEqual({ description: 'a cat' });
  });

  test('confirming resets the form once and asks to focus the style selector', async () => {
    const resetForm = jest.fn();

    useAiGenerateStore.setState({ inputFields: { description: 'a cat' }, resetForm });

    const { styleFocusRequest } = useAiGenerateStore.getState();

    render(<Header />);

    fireEvent.click(resetButton());
    await screen.findByText('Reset this form?');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    });

    expect(resetForm).toHaveBeenCalledTimes(1);
    expect(useAiGenerateStore.getState().styleFocusRequest).toBe(styleFocusRequest + 1);
  });

  test('Close closes the drawer', () => {
    useCanvasStore.setState({ drawerMode: 'ai-generate' });
    render(<Header />);
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(useCanvasStore.getState().drawerMode).toBe('none');
  });
});
