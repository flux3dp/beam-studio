import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { showMaterialBrowser } from '@core/app/components/dialogs/MaterialBrowser/show';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

import MaterialChip from './MaterialChip';
import { useAppliedMaterial } from './useAppliedMaterial';

const mockState = { module: { value: LayerModule.LASER_UNIVERSAL } };

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (selector: (state: typeof mockState) => unknown) => selector(mockState),
}));
jest.mock('@core/app/components/dialogs/MaterialBrowser/show', () => ({ showMaterialBrowser: jest.fn() }));
jest.mock('./useAppliedMaterial', () => ({ useAppliedMaterial: jest.fn() }));

describe('MaterialChip', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useAppliedMaterial).mockReturnValue({ applied: null, isVarious: false });
  });

  test.each(['default', 'modal', 'panel-item'] as const)('opens the browser from %s', (UIType) => {
    render(<MaterialChip UIType={UIType} />);

    const button = screen.getByRole('button', { name: /Material Browser.*Manual settings/ });

    expect(document.querySelectorAll('#material-chip')).toHaveLength(1);
    fireEvent.click(button);
    expect(showMaterialBrowser).toHaveBeenCalledWith({
      module: LayerModule.LASER_UNIVERSAL,
      writeLayers: UIType !== 'modal',
    });
  });

  test('mixed layers show the mixed selection label', () => {
    jest.mocked(useAppliedMaterial).mockReturnValue({ applied: null, isVarious: true });
    render(<MaterialChip UIType="default" />);

    expect(screen.getByText('Various Presets')).toBeVisible();
    expect(screen.queryByText('Manual settings')).not.toBeInTheDocument();
  });

  test('applied material exposes the full name, variant, preset and modification status', () => {
    jest.mocked(useAppliedMaterial).mockReturnValue({
      applied: {
        isModified: true,
        material: { category: 'wood', id: 'plywood', name: 'Plywood', presets: [] },
        preset: { id: 'cut', name: 'Cutting', origin: 'user', settings: {} },
        variant: { id: 'thin', thicknessNum: 3, thicknessUnit: 'mm' },
      },
      isVarious: false,
    });
    render(<MaterialChip UIType="default" />);

    const button = screen.getByRole('button', { name: /Material Browser.*Plywood.*3 mm.*Cutting.*Parameters edited/ });

    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).toHaveTextContent('3 mm · Cutting');
  });
});
