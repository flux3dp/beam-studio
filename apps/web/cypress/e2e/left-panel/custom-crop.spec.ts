import { openFullResolutionEditor } from '../../support/image';

const width = '.ant-modal input[aria-label="Width (mm)"]';
const height = '.ant-modal input[aria-label="Height (mm)"]';

describe('Custom image crop size', () => {
  beforeEach(() => {
    cy.viewport(1280, 720);
    openFullResolutionEditor();
    cy.uploadImage('flux.png');
    cy.showPanel('objects');
    cy.get('#svg_1').invoke('attr', 'origImage').as('original', { type: 'static' });
    cy.get('#crop').click({ force: true });
    cy.get('.ant-modal output').should('have.text', '300.00 × 210.00 mm');
    cy.get('.ant-modal .ant-select-selector').click();
    cy.contains('.ant-select-item-option', 'Custom size').click();
    cy.get(width).clear().type('120');
    cy.get(height).clear().type('80');
    cy.get('.ant-modal output').should('contain.text', '120.00 × 80.00 mm · 1200 × 800 px');
    cy.get('.ant-modal-footer').should(($footer) => {
      expect($footer[0].getBoundingClientRect().bottom).to.be.at.most(720);
    });
  });

  it('keeps the center while locked and undoes the applied crop in one step', () => {
    cy.contains('.ant-modal label', 'Lock Aspect').click();
    cy.get(width).clear().type('144');
    cy.get(height).should('have.value', '96.00');
    cy.get('.ant-modal output').should('contain.text', '144.00 × 96.00 mm · 1440 × 960 px');
    cy.contains('.ant-modal button', 'OK').click();
    cy.get('.ant-modal', { timeout: 20000 }).should('not.exist');
    cy.get('#svg_1').should(($image) => {
      expect(Number($image.attr('width'))).to.equal(1440);
      expect(Number($image.attr('height'))).to.equal(960);
      expect(Number($image.attr('x'))).to.equal(780);
      expect(Number($image.attr('y'))).to.equal(570);
    });
    cy.get('[title^="Undo ("]').click();
    cy.get('#svg_1').should(function ($image) {
      expect($image.attr('origImage')).to.equal(this.original);
      expect(Number($image.attr('width'))).to.equal(3000);
      expect(Number($image.attr('height'))).to.equal(2100);
    });
  });

  it('blocks overflow and unapproved rounding, then cancels without changing the document', () => {
    const frame = '.ant-modal [aria-keyshortcuts]';

    cy.get(frame).focus().should('have.focus');

    for (const key of ['Delete', 'Backspace']) {
      cy.get(frame).trigger('keydown', { eventConstructor: 'KeyboardEvent', key });
      cy.get(frame).trigger('keyup', { eventConstructor: 'KeyboardEvent', key });
      cy.get('#svg_1').should('exist');
    }

    cy.get(width).clear().type('301');
    cy.contains('.ant-modal button', 'OK').should('be.disabled');
    cy.get(width).clear().type('120.23');
    cy.get('.ant-modal output').should('contain.text', '120.20 × 80.00 mm · 1202 × 800 px');
    cy.contains('.ant-modal button', 'OK').should('be.disabled');
    cy.contains('.ant-modal label', 'Use the rounded size shown above').click();
    cy.contains('.ant-modal button', 'OK').should('be.enabled');
    cy.contains('.ant-modal button', 'Cancel').click();
    cy.get('.ant-modal').should('not.exist');
    cy.get('#svg_1').should(function ($image) {
      expect($image.attr('origImage')).to.equal(this.original);
      expect(Number($image.attr('width'))).to.equal(3000);
    });
    cy.get('[title^="Undo ("]').click();
    cy.get('#svg_1').should('not.exist');
  });
});
