import { md5 } from '../../support/utils';

const exampleList = [
  {
    label: 'Example of beamo',
    type: 'Example Files',
    beam: '83640fb78e506e2c4c6cdbf3edca17d5',
  },
  {
    label: 'Example of Beambox',
    type: 'Example Files',
    beam: 'af8165dcc2a26c5ead63483032481fe0',
  },
  {
    label: 'Material Engraving Test',
    type: 'Material Test',
    beam: 'a6cfbf1f31511cd56e99c06e2ac19a8f',
  },
  {
    label: 'Material Engraving Test - Classic',
    type: 'Material Test',
    beam: '5f9b8ff4c5d97e48a1e35f79feb2b1a2',
  },
  {
    label: 'Material Cutting Test',
    type: 'Material Test',
    beam: '29730b6d1c629eb6950aa67fc15f3c85',
  },
  {
    label: 'Material Cutting Test - Simple',
    type: 'Material Test',
    beam: '1a75547216877c387db36db4e38f33b8',
  },
  {
    label: 'Material Line Test',
    type: 'Material Test',
    beam: '39585548dfc75a14c909a370cb264928',
  },
  {
    label: 'beamo & Beambox Focus Probe - 3mm',
    type: 'Accessories',
    beam: '5f34e92af0bd7effb3b7a463aade7dc6',
  },
];

const openExample = (name: string, type?: string) => {
  cy.getMenuItem(type ? ['File', 'Examples', type] : ['File', 'Examples'], name).click();
};

const validateExample = (expectedHash: string) => {
  cy.findByTestId('Layer 1', { timeout: 10000 }).should('not.exist');
  cy.get('#svgcontent').should('have.attr', 'viewBox', '0 0 4000 3750');
  // Keep the complete layer markup under test without hashing the zoom-dependent SVG viewport.
  cy.get('#svgcontent')
    .invoke('prop', 'innerHTML')
    .then((html) => {
      expect(md5(html)).to.equal(expectedHash);
    });
};

describe('Example Import (BeamSeries)', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  exampleList.forEach(({ label, beam, type }) => {
    it(`Import ${label} in BeamSeries`, () => {
      openExample(label, type);
      validateExample(beam);
    });
  });
});
