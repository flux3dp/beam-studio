import React from 'react';

import { fireEvent, render } from '@testing-library/react';

let mockEntries: any[] = [];
const mockGetCatalogView = jest.fn();

// which projects a model gets, and in what order, is covered in catalog.spec
jest.mock('@core/helpers/projectTemplates/catalog', () => ({
  getCatalogView: (...args: any[]) => mockGetCatalogView(...args),
  getViewEntries: () => mockEntries,
}));
jest.mock('@core/app/components/ProjectTemplates/EntryPreview', () => () => null);
jest.mock('@core/helpers/projectTemplates/text', () => ({
  formatSize: () => '70 × 40 mm',
  formatStock: () => 'Plywood',
  getEntrySummary: () => 'Summary',
  getEntryTitle: (entry: { key: string }) => entry.key,
  getTemplatePitch: () => '',
}));
jest.mock('@core/helpers/projectTemplates/launch', () => ({ launchTemplate: jest.fn() }));

import MachineTemplates from './MachineTemplates';

const template = (id: string) => ({
  item: {},
  key: `template:${id}:beambox`,
  kind: 'template',
  variant: { layers: [] },
  workarea: 'fbb1b',
});
const example = { key: 'example:IMPORT_EXAMPLE:fbb1b', kind: 'machine-example' };

describe('MachineTemplates', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEntries = [];
  });

  it('shows nothing when the catalog has no project for the model', () => {
    mockEntries = [example];

    const { container } = render(<MachineTemplates onShowAll={jest.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('names the model and shows its first four projects, without machine examples', () => {
    mockEntries = [example, ...['a', 'b', 'c', 'd', 'e', 'f'].map(template)];

    const { getAllByRole, getByRole } = render(<MachineTemplates onShowAll={jest.fn()} />);

    expect(mockGetCatalogView).toHaveBeenCalledWith('fbb1b');
    expect(getByRole('region', { name: 'Templates for Beambox' })).toBeInTheDocument();
    expect(getAllByRole('listitem').map((item) => item.querySelector('button')?.getAttribute('aria-label'))).toEqual([
      'template:a:beambox',
      'template:b:beambox',
      'template:c:beambox',
      'template:d:beambox',
    ]);
  });

  it('previews on Recent Files, then opens the whole catalog only from Show all', () => {
    const onShowAll = jest.fn();

    mockEntries = ['a', 'b', 'c', 'd', 'e'].map(template);

    const { getByRole } = render(<MachineTemplates onShowAll={onShowAll} />);

    fireEvent.click(getByRole('button', { name: 'template:b:beambox' }));
    expect(getByRole('dialog', { name: 'template:b:beambox' })).toBeInTheDocument();
    expect(onShowAll).not.toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: 'Close' }));
    expect(getByRole('button', { name: 'template:b:beambox' })).toHaveFocus();

    fireEvent.click(getByRole('button', { name: 'Show all 5' }));
    expect(onShowAll).toHaveBeenCalledTimes(1);
  });

  it('has no Show all when every project is already on screen', () => {
    mockEntries = ['a', 'b', 'c', 'd'].map(template);

    const { queryByRole } = render(<MachineTemplates onShowAll={jest.fn()} />);

    expect(queryByRole('button', { name: /Show all/ })).toBeNull();
  });
});
