import dialogCaller from '@core/app/actions/dialog-caller';

/**
 * Opens the Material Test Generator for the current mode: inner engraving documents get the 3D
 * version. Shared by the Generators panel and the layer parameter panel.
 */
const showMaterialTestGenerator = (isInnerEngraving: boolean, onClose?: () => void): void => {
  if (isInnerEngraving) {
    dialogCaller.showInnerEngravingMaterialTestGenerator(onClose);
  } else {
    dialogCaller.showMaterialTestGenerator(onClose);
  }
};

export default showMaterialTestGenerator;
