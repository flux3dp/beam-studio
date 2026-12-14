import { md5 } from '../../support/utils';

const isWindows = Cypress.platform === 'win32';

const exampleList = [
  {
    label: 'Example of Ador Laser',
    path: ['Example Files', 'Ador'],
    ador: '43d47b7d189cd40eae7a2d5dfcb70be1',
  },
  {
    label: 'Example of Ador Printing - Single Color',
    path: ['Example Files', 'Ador'],
    ador: '6413ca2546b31ea45bd130dbadc67354',
  },
  {
    label: 'Example of Ador Printing - Full Color',
    path: ['Example Files', 'Ador'],
    ador: 'fc269cef11fecb6cfd0d4de7a47706ea',
  },
  {
    label: 'Example of beamo',
    path: ['Example Files'],
    ador: '06d7d7e45ac9fc74c7fa934445b25095',
  },
  {
    label: 'Example of Beambox',
    path: ['Example Files'],
    ador: '00ef0c18ca94f7b32be94e7f268709d3',
  },
  {
    label: 'Material Engraving Test',
    path: ['Material Test'],
    ador: '16f386cbad1f11ccd4b9bf2d5e034406',
  },
  {
    label: 'Material Engraving Test - Classic',
    path: ['Material Test'],
    ador: '7197fdbffa41ef920e0201758da18520',
  },
  {
    label: 'Material Cutting Test',
    path: ['Material Test'],
    ador: '00b29d6a1ec55e826082c7375f4416f9',
  },
  {
    label: 'Material Cutting Test - Simple',
    path: ['Material Test'],
    ador: '9d13274ee18e631da5f311c3b087e601',
  },
  {
    label: 'Material Printing Test',
    path: ['Material Test'],
    ador: '1ce9f65477ba9b906a6e283ae0414b22',
  },
  {
    label: 'beamo & Beambox Focus Probe - 3mm',
    path: ['Accessories'],
    ador: '65cfc45e78a8d4c33ecb9b2aa2b7905e',
  },
];

const openExample = (name: string, path: string[]) => {
  cy.getMenuItem(['File', 'Examples', ...path], name).click();
};

const validateExample = (expectedHash?: string) => {
  if (!expectedHash) {
    cy.get('.ant-modal-content')
      .contains('The selected example file is not supported by the current work area.')
      .should('exist');
    return;
  }

  cy.findByTestId('Layer 1', { timeout: 10000 }).should('not.exist');
  cy.get('#svgcontent').should('have.attr', 'viewBox', '0 0 4300 3200');
  // Keep the complete layer markup under test without hashing the zoom-dependent SVG viewport.
  cy.get('#svgcontent')
    .invoke('prop', 'innerHTML')
    .then((html) => {
      expect(md5(html)).to.equal(expectedHash);
    });
};

describe('Example Import (Ador)', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  exampleList.forEach(({ label, ador, path }) => {
    it(`Import ${label} in Ador`, () => {
      cy.changeWorkarea('Ador');
      openExample(label, path);
      validateExample(ador);
    });
  });
});
