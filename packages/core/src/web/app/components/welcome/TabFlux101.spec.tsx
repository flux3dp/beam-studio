import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockShowLoginDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({ showLoginDialog: () => mockShowLoginDialog() }));
jest.mock('@core/app/components/dialogs/Flux101', () => ({ showCertificate: jest.fn() }));
jest.mock('@core/app/components/dialogs/Flux101/CourseBody', () => 'mock-course-body');
jest.mock('@core/app/components/dialogs/Flux101/sync', () => ({ warnIfClaimed: jest.fn() }));

const mockCreditsEarned = jest.fn();
const mockOwnerKey = jest.fn();

jest.mock('@core/app/components/dialogs/Flux101/progress', () => ({
  ANONYMOUS: 'anonymous',
  completedCount: () => 0,
  creditsEarned: () => mockCreditsEarned(),
  isChapterComplete: () => false,
  isCourseComplete: () => false,
  ownerKey: () => mockOwnerKey(),
  useFlux101Bucket: () => ({ lessons: {} }),
}));

import TabFlux101 from './TabFlux101';

describe('test TabFlux101', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreditsEarned.mockReturnValue(0);
    mockOwnerKey.mockReturnValue('anonymous');
  });

  it('should state the reward before any lesson is watched, with a way to sign in', () => {
    const { getByText } = render(<TabFlux101 />);

    expect(
      getByText(/0 \/ 23 lessons completed · Earn 0\.5 AI credits for each lesson you finish \(11\.5 in total\)/),
    ).toBeInTheDocument();

    fireEvent.click(getByText('Sign in to collect'));
    expect(mockShowLoginDialog).toHaveBeenCalledTimes(1);
  });

  it('should show the earned credits and no sign-in link to a signed-in user', () => {
    mockCreditsEarned.mockReturnValue(1.5);
    mockOwnerKey.mockReturnValue('user@example.com');

    const { getByText, queryByText } = render(<TabFlux101 />);

    expect(getByText(/1\.5 AI credits earned/)).toBeInTheDocument();
    expect(queryByText(/for each lesson you finish/)).not.toBeInTheDocument();
    expect(queryByText('Sign in to collect')).not.toBeInTheDocument();
  });
});
