import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import PrintPreview from './PrintPreview';

test('rejects a broken image and decodes a replacement before publishing it', async () => {
  const onChange = jest.fn();
  const { createObjectURL, revokeObjectURL } = URL;
  const { decode } = HTMLImageElement.prototype;

  URL.createObjectURL = jest.fn().mockReturnValueOnce('blob:bad').mockReturnValueOnce('blob:ok');
  URL.revokeObjectURL = jest.fn();
  HTMLImageElement.prototype.decode = jest
    .fn()
    .mockRejectedValueOnce(new Error('broken'))
    .mockResolvedValueOnce(undefined);

  try {
    const { container } = render(<PrintPreview disabled={false} locale={0} onChange={onChange} />);
    const pick = (name: string) =>
      fireEvent.change(container.querySelector('input')!, {
        target: { files: [new File(['photo'], name, { type: 'image/png' })] },
      });

    pick('broken.png');
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to read photo');
    expect(screen.queryByText('Remove')).toBeNull();
    expect(onChange).not.toHaveBeenCalledWith('blob:bad');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:bad');
    pick('replacement.png');
    fireEvent.click(await screen.findByText('Remove'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onChange).toHaveBeenCalledWith('blob:ok');
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:ok');
  } finally {
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    HTMLImageElement.prototype.decode = decode;
  }
});
