import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { setStorage } from '@core/app/stores/storageStore';

const mockClearScene = jest.fn();
const mockImportImage = jest.fn();

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({
  clearScene: (...args: any[]) => mockClearScene(...args),
  importImage: (...args: any[]) => mockImportImage(...args),
}));

const mockSelectLesson = jest.fn();
const mockIsCourseComplete = jest.fn();

jest.mock('@core/app/components/dialogs/Flux101/flux101Store', () => ({
  useFlux101Store: { getState: () => ({ selectLesson: mockSelectLesson }) },
}));
jest.mock('@core/app/components/dialogs/Flux101/progress', () => ({
  continueLessonId: () => '2-2',
  isCourseComplete: () => mockIsCourseComplete(),
  useFlux101Bucket: () => ({ lessons: {} }),
}));

const mockLoadExampleFile = jest.fn();
const mockGetStarterExampleKey = jest.fn();

// the model → example mapping itself is covered in exampleFiles.spec
jest.mock('@core/helpers/menubar/exampleFiles', () => ({
  getStarterExampleKey: (...args: any[]) => mockGetStarterExampleKey(...args),
  loadExampleFile: (...args: any[]) => mockLoadExampleFile(...args),
}));

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

import StartSection from './StartSection';

describe('test StartSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.location.hash = '';
    setStorage('selected-device', undefined);
    mockIsCourseComplete.mockReturnValue(false);
  });

  test('should lead to the next FLUX 101 lesson until the course is finished', () => {
    const onOpenCourse = jest.fn();
    const { getByText, queryByText, rerender } = render(<StartSection onOpenCourse={onOpenCourse} />);

    fireEvent.click(getByText(/^Next lesson: 2-2 .+ \(\d+:\d\d\)$/));
    expect(mockSelectLesson).toHaveBeenCalledWith('2-2');
    expect(onOpenCourse).toHaveBeenCalledTimes(1);

    mockIsCourseComplete.mockReturnValue(true);
    rerender(<StartSection onOpenCourse={onOpenCourse} />);
    expect(queryByText(/^Next lesson/)).not.toBeInTheDocument();
  });

  test('should offer a new project, opening a file and connecting a machine', () => {
    const { container, getByText } = render(<StartSection />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('New Project'));
    expect(mockClearScene).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Open'));
    expect(mockImportImage).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Connect a Machine'));
    expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');
  });

  test('should not ask to connect a machine once one is set up', () => {
    setStorage('selected-device', 'mock-uuid');

    const { queryByText } = render(<StartSection />);

    expect(queryByText('Connect a Machine')).not.toBeInTheDocument();
  });
});

describe('StartSection example card', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetStarterExampleKey.mockImplementation((model: string) =>
      model === 'fbm2' ? 'IMPORT_EXAMPLE_BEAMO_2_LASER' : null,
    );
  });

  test('offers the example for the current model, after Open, and opens it once on a double click', async () => {
    let finishLoading: () => void = () => {};

    mockLoadExampleFile.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishLoading = resolve;
        }),
    );
    useGlobalPreferenceStore.setState({ model: 'fbm2' });

    const { getByRole } = render(<StartSection />);
    const card = getByRole('button', { name: /^Open an Example/ });

    expect(mockGetStarterExampleKey).toHaveBeenCalledWith('fbm2');
    expect(card).toHaveTextContent('Open an ExampleEdit a laser design for beamo II.');
    expect(card.previousElementSibling).toHaveAttribute('id', 'welcome-open-file');

    fireEvent.click(card);
    fireEvent.click(card);

    expect(mockLoadExampleFile).toHaveBeenCalledTimes(1);
    expect(mockLoadExampleFile).toHaveBeenCalledWith('IMPORT_EXAMPLE_BEAMO_2_LASER');

    await act(async () => finishLoading());
    fireEvent.click(card);
    expect(mockLoadExampleFile).toHaveBeenCalledTimes(2);
  });

  test.each(['fpm1', 'fuv1'] as const)('has no card and no empty slot when %s has no example', (model) => {
    useGlobalPreferenceStore.setState({ model });

    const { container, queryByText } = render(<StartSection />);

    expect(queryByText('Open an Example')).not.toBeInTheDocument();
    expect(container.querySelector('#welcome-open-example')).toBeNull();
  });
});
