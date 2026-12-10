import React from 'react';

import { render } from '@testing-library/react';

import { getAddOnInfo } from '@core/app/constants/addOn';
import { getWorkarea } from '@core/app/constants/workarea-constants';

jest.mock('@core/app/svgedit/workarea', () => ({ height: 3750 }));
jest.mock('@core/implementations/browser', () => ({ open: jest.fn() }));
jest.mock('./PassThroughContext', () => {
  const { createContext } = jest.requireActual('react');

  return { PassThroughContext: createContext(null) };
});

import Controls from './Controls';
import { PassThroughContext } from './PassThroughContext';

const renderControls = (guideMarkShown: boolean) =>
  render(
    <PassThroughContext
      value={
        {
          addOnInfo: getAddOnInfo('ado1'),
          guideMark: { show: guideMarkShown, width: 40, x: 400 },
          handleExport: jest.fn(),
          passThroughHeight: 200,
          referenceLayer: false,
          setGuideMark: jest.fn(),
          setPassThroughHeight: jest.fn(),
          setReferenceLayer: jest.fn(),
          workarea: 'ado1',
          workareaObj: getWorkarea('ado1'),
        } as any
      }
    >
      <Controls />
    </PassThroughContext>,
  );

describe('pass-through Controls', () => {
  test('shows each explanation under its switch, with the new labels', () => {
    const { container, getByText, queryByText } = renderControls(false);

    expect(getByText('Design Height')).toBeInTheDocument();
    expect(getByText('Section Height')).toBeInTheDocument();

    const refDesc = getByText('Reference layers help align sections. Their repeat count starts at 0.');
    const guideDesc = getByText('Adds marks to engrave for alignment between sections.');

    expect(refDesc).toHaveAttribute('id', 'pass-through-ref-layer-desc');
    expect(guideDesc).toHaveAttribute('id', 'pass-through-guide-mark-desc');

    const switches = container.querySelectorAll('button[role="switch"]');

    expect(switches[0]).toHaveAttribute('aria-describedby', 'pass-through-ref-layer-desc');
    expect(switches[1]).toHaveAttribute('aria-describedby', 'pass-through-guide-mark-desc');
    expect(refDesc.parentElement).toContainElement(switches[0] as HTMLElement);
    expect(guideDesc.parentElement).toContainElement(switches[1] as HTMLElement);
    expect(queryByText(/^1\./)).not.toBeInTheDocument();
    expect(queryByText('Length')).not.toBeInTheDocument();
  });

  test('shows Length and X Coordinate below the guide mark explanation when it is on', () => {
    const { getByText } = renderControls(true);

    const guideDesc = getByText('Adds marks to engrave for alignment between sections.');
    const length = getByText('Length');

    expect(getByText('X Coordinate')).toBeInTheDocument();

    expect(guideDesc.compareDocumentPosition(length) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
