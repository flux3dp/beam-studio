const mockShowMaterialTestGenerator = jest.fn();
const mockShowInnerEngravingMaterialTestGenerator = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showInnerEngravingMaterialTestGenerator: (...args: any[]) => mockShowInnerEngravingMaterialTestGenerator(...args),
  showMaterialTestGenerator: (...args: any[]) => mockShowMaterialTestGenerator(...args),
}));

import showMaterialTestGenerator from './showMaterialTestGenerator';

describe('showMaterialTestGenerator', () => {
  beforeEach(() => jest.clearAllMocks());

  test('opens the 2D generator with the close callback', () => {
    const onClose = jest.fn();

    showMaterialTestGenerator(false, onClose);
    expect(mockShowMaterialTestGenerator).toHaveBeenCalledWith(onClose);
    expect(mockShowInnerEngravingMaterialTestGenerator).not.toHaveBeenCalled();
  });

  test('opens the inner engraving generator in inner engraving mode', () => {
    showMaterialTestGenerator(true);
    expect(mockShowInnerEngravingMaterialTestGenerator).toHaveBeenCalledWith(undefined);
    expect(mockShowMaterialTestGenerator).not.toHaveBeenCalled();
  });
});
