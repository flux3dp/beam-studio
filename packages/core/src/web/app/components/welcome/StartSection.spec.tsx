import React from 'react';

import { fireEvent, render } from '@testing-library/react';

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
