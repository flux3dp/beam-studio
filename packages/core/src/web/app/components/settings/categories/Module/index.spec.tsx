import React from 'react';

import { render } from '@testing-library/react';

import { useDocumentStore } from '@core/app/stores/documentStore';

jest.mock('../../shared', () => ({
  SettingsCard: ({ children }: any) => <div>{children}</div>,
  SettingSelect: ({ defaultValue, id }: any) => (
    <div>
      mock-select id:{id} default:{defaultValue}
    </div>
  ),
}));
jest.mock('./AdorSettings', () => () => <div>mock-ador-settings</div>);
jest.mock('./Beamo2Settings', () => () => <div>mock-beamo2-settings</div>);
jest.mock('./BeamoSettings', () => () => <div>mock-beamo-settings</div>);

import Module from './index';

describe('test Module', () => {
  test.each([
    ['ado1', 'ado1', 'mock-ador-settings'],
    ['fbm2', 'fbm2', 'mock-beamo2-settings'],
    ['fbm1', 'fbm1', 'mock-beamo-settings'],
    ['fbb2', 'fbm1', 'mock-beamo-settings'],
    ['fpm1', 'fbm1', 'mock-beamo-settings'],
  ])('opens on the document model %s', (workarea, expected, settings) => {
    useDocumentStore.setState({ workarea } as any);

    const { container, getByText } = render(<Module unitInputProps={{}} />);

    expect(container).toHaveTextContent(`mock-select id:module-selector default:${expected}`);
    expect(getByText(settings)).toBeInTheDocument();
  });

  test('does not follow later document changes', () => {
    useDocumentStore.setState({ workarea: 'ado1' } as any);

    const { container, rerender } = render(<Module unitInputProps={{}} />);

    useDocumentStore.setState({ workarea: 'fbm2' } as any);
    rerender(<Module unitInputProps={{}} />);
    expect(container).toHaveTextContent('default:ado1');
    expect(container).toHaveTextContent('mock-ador-settings');
  });
});
