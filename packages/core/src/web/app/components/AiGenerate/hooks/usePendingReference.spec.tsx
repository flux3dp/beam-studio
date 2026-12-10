import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useAiGenerateStore } from '../useAiGenerateStore';

import { useAiConfigQuery } from './useAiConfigQuery';
import { usePendingReference } from './usePendingReference';

jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));
jest.mock('./useAiConfigQuery', () => ({ useAiConfigQuery: jest.fn() }));

const mockUseAiConfigQuery = useAiConfigQuery as jest.Mock;

const style = (id: string, displayName: string, modes: string[], keys: string[]) => ({
  displayName,
  id,
  inputFields: keys.map((key) => ({ key, label: key, placeholder: '', required: false })),
  modes,
  previewImage: '',
  tags: [],
});
const CUSTOMIZE = style('customize', 'Custom Creation', ['edit', 'text-to-image'], ['description']);
const LOGO = style('logo', 'Logo', ['text-to-image'], ['description', 'textToDisplay']);
const PHOTO = style('photo', 'Photo Edit', ['edit'], ['description']);

const setConfig = (styles: any[], overrides = {}) =>
  mockUseAiConfigQuery.mockReturnValue({
    data: { categories: [], styles },
    isError: false,
    isFetching: false,
    ...overrides,
  });

const file = new File(['png'], 'canvas-image.png', { type: 'image/png' });
const existing = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `ref-${i}`, type: 'url' as const, url: `u${i}` }));

const Harness = ({ isOpen = true }: { isOpen?: boolean }) => <>{usePendingReference(isOpen)}</>;

describe('usePendingReference', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAiGenerateStore.getState().resetForm();
    useAiGenerateStore.setState({ pendingReference: file, referenceNotice: null });
  });

  test('appends to the references of a style that takes images, after the existing ones', () => {
    setConfig([CUSTOMIZE, LOGO]);
    useAiGenerateStore.setState({
      imageInputs: existing(2),
      inputFields: { description: 'cat' },
      styleId: 'customize',
    });
    render(<Harness />);

    const { imageInputs, inputFields, pendingReference, styleId } = useAiGenerateStore.getState();

    expect(imageInputs).toHaveLength(3);
    expect(imageInputs[2]).toMatchObject({ file, type: 'file' });
    expect(inputFields).toEqual({ description: 'cat' });
    expect(styleId).toBe('customize');
    expect(pendingReference).toBeNull();
  });

  test('waits for the style configuration', () => {
    setConfig([CUSTOMIZE], { isFetching: true });
    useAiGenerateStore.setState({ styleId: 'customize' });

    const { rerender } = render(<Harness />);

    expect(useAiGenerateStore.getState().imageInputs).toHaveLength(0);
    setConfig([CUSTOMIZE]);
    rerender(<Harness />);
    expect(useAiGenerateStore.getState().imageInputs).toHaveLength(1);
  });

  test('closing AI Create drops the pending image', () => {
    setConfig([CUSTOMIZE], { isFetching: true });
    render(<Harness isOpen={false} />);
    expect(useAiGenerateStore.getState().pendingReference).toBeNull();
  });

  describe('with a style that does not take images', () => {
    beforeEach(() => {
      useAiGenerateStore.setState({ inputFields: { description: 'cat', textToDisplay: 'Hi' }, styleId: 'logo' });
    });

    test('asks to switch to Custom Creation; Cancel keeps everything', async () => {
      setConfig([LOGO, PHOTO, CUSTOMIZE]);
      render(<Harness />);

      expect(await screen.findByText('Switch to Custom Creation to add this image?')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByText('Switch and add image')).not.toBeInTheDocument());

      const { imageInputs, inputFields, styleId } = useAiGenerateStore.getState();

      expect(styleId).toBe('logo');
      expect(inputFields).toEqual({ description: 'cat', textToDisplay: 'Hi' });
      expect(imageInputs).toHaveLength(0);
    });

    test('confirming switches the style and adds the image', async () => {
      setConfig([LOGO, PHOTO, CUSTOMIZE]);
      render(<Harness />);

      await screen.findByText('Switch to Custom Creation to add this image?');
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Switch and add image' }));
      });

      const { imageInputs, inputFields, styleId } = useAiGenerateStore.getState();

      expect(styleId).toBe('customize');
      expect(inputFields).toEqual({ description: 'cat' });
      expect(imageInputs).toEqual([expect.objectContaining({ file })]);
    });

    test('offers the first style that takes images when Custom Creation does not', async () => {
      setConfig([LOGO, PHOTO, { ...CUSTOMIZE, modes: ['text-to-image'] }]);
      render(<Harness />);
      expect(await screen.findByText('Switch to Photo Edit to add this image?')).toBeInTheDocument();
    });

    test('says so when no style takes images', () => {
      setConfig([LOGO]);
      render(<Harness />);
      expect(useAiGenerateStore.getState().referenceNotice).toBe('No available style accepts reference images.');
      expect(useAiGenerateStore.getState().imageInputs).toHaveLength(0);
    });
  });

  test('at 10 references explains the limit and changes nothing', () => {
    setConfig([LOGO, CUSTOMIZE]);
    useAiGenerateStore.setState({ imageInputs: existing(10), styleId: 'logo' });
    render(<Harness />);

    const { imageInputs, referenceNotice, styleId } = useAiGenerateStore.getState();

    expect(referenceNotice).toBe('You already have 10 reference images. Remove one, then try again.');
    expect(imageInputs).toHaveLength(10);
    expect(styleId).toBe('logo');
    expect(screen.queryByText(/Switch to/)).not.toBeInTheDocument();
  });
});
