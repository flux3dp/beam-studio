import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

const mockUseSvgPreview = jest.fn();

jest.mock('./useSvgPreview', () => ({
  useSvgPreview: (...args: unknown[]) => mockUseSvgPreview(...args),
}));

import SvgImportPreview from './index';

const lang = i18n.lang.beambox.popup.import_svg;
const props: React.ComponentProps<typeof SvgImportPreview> = {
  doc: new DOMParser().parseFromString('<svg><path /></svg>', 'image/svg+xml'),
  onChange: jest.fn(),
  options: [
    { description: 'Keep groups', label: 'Source', value: 'layer' },
    { description: 'Split by color', label: 'Color', value: 'color' },
    { description: 'Remove fills', label: 'Single', value: 'nolayer' },
  ],
  printing: false,
  titleId: 'import-title',
  value: 'color',
};

describe('SvgImportPreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseSvgPreview.mockReturnValue({
      colors: 3,
      hasFill: true,
      kind: 'color',
      layers: 2,
      status: 'ready',
      url: 'blob:color',
    });
  });

  test('groups and focuses native radios, announces estimates and selects from the whole row', () => {
    const { container, getByRole, getByText } = render(
      <>
        <h2 id={props.titleId}>Layering</h2>
        <SvgImportPreview {...props} description={<a href="#help">Guide</a>} />
      </>,
    );
    const color = getByRole('radio', { name: 'Color' });
    const source = getByRole('radio', { name: 'Source' });

    expect(getByRole('radiogroup', { name: 'Layering' })).toContainElement(color);
    expect(color).toBeChecked();
    expect(color).toHaveFocus();
    expect(color).toHaveAttribute('name', props.titleId);
    expect(source).toHaveAttribute('name', props.titleId);
    expect(color).toHaveAccessibleDescription(`Split by color ${lang.preview_colors.replace('%s', '3')}`);
    expect(source).toHaveAccessibleDescription(`Keep groups ${lang.preview_layers.replace('%s', '2')}`);
    expect(getByRole('img')).toHaveAttribute('src', 'blob:color');
    expect(container.querySelector('svg')).toBeNull();
    expect(getByText(lang.preview_estimate)).toBeVisible();
    expect(getByRole('link', { name: 'Guide' })).toBeVisible();
    fireEvent.click(getByText('Keep groups'));
    expect(props.onChange).toHaveBeenCalledWith('layer');
  });

  test('uses the first eligible option when the saved choice is hidden and keeps printing guidance', () => {
    const options = [
      ...props.options.filter(({ value }) => value === 'layer'),
      { description: 'Keep fills', label: 'Single', value: 'nolayer' as const },
    ];
    const doc = new Blob();

    mockUseSvgPreview.mockReturnValue({ hasFill: false, kind: 'source', status: 'ready', url: 'blob:source' });

    const { getByRole, getByText, queryByRole } = render(
      <SvgImportPreview {...props} doc={doc} options={options} printing />,
    );
    const source = getByRole('radio', { name: 'Source' });

    expect(mockUseSvgPreview).toHaveBeenCalledWith(doc, true, 'layer');
    expect(source).toBeChecked();
    expect(source).toHaveFocus();
    expect(source).toHaveAccessibleDescription('Keep groups');
    expect(queryByRole('radio', { name: 'Color' })).toBeNull();
    expect(getByText('Keep fills')).toBeVisible();
    expect(getByText(lang.preview_original)).toBeVisible();
  });

  test('replaces artwork on mode change and softens the warning only for confirmed unfilled vectors', () => {
    const { getByRole, getByText, queryByText, rerender } = render(<SvgImportPreview {...props} />);
    const image = getByRole('img');

    expect(getByText('Remove fills')).toBeVisible();
    mockUseSvgPreview.mockReturnValue({ hasFill: false, kind: 'outline', status: 'ready', url: 'blob:outline' });
    rerender(<SvgImportPreview {...props} value="nolayer" />);
    expect(mockUseSvgPreview).toHaveBeenLastCalledWith(props.doc, false, 'nolayer');
    expect(image).not.toBeInTheDocument();
    expect(getByRole('img')).toHaveAttribute('src', 'blob:outline');
    expect(getByRole('figure')).toHaveTextContent(lang.preview_outlines);
    expect(queryByText('Remove fills')).toBeNull();
    expect(getByText(lang.preview_no_fill)).toBeVisible();
  });

  test('keeps controls usable while loading, on failure, and after an image fails to decode', () => {
    mockUseSvgPreview.mockReturnValue({ kind: 'source', status: 'loading' });

    const { getByRole, getByText, queryByRole, rerender } = render(<SvgImportPreview {...props} />);

    expect(getByText(lang.preview_loading)).toBeVisible();
    mockUseSvgPreview.mockReturnValue({ kind: 'source', status: 'unavailable' });
    rerender(<SvgImportPreview {...props} />);
    expect(getByText(lang.preview_unavailable)).toBeVisible();
    expect(queryByRole('img')).toBeNull();
    mockUseSvgPreview.mockReturnValue({ kind: 'source', status: 'ready', url: 'blob:failed' });
    rerender(<SvgImportPreview {...props} />);
    fireEvent.error(getByRole('img'));
    expect(queryByRole('img')).toBeNull();
    expect(getByText(lang.preview_unavailable)).toBeVisible();
    fireEvent.click(getByRole('radio', { name: 'Single' }));
    expect(props.onChange).toHaveBeenCalledWith('nolayer');
    mockUseSvgPreview.mockReturnValue({ kind: 'outline', status: 'ready', url: 'blob:recovered' });
    rerender(<SvgImportPreview {...props} value="nolayer" />);
    expect(getByRole('img')).toHaveAttribute('src', 'blob:recovered');
  });
});
