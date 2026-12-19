import { assertExteriorContours, assertImageHash, cropFromBottom, openFullResolutionEditor } from '../../support/image';

// Helper functions for common operations
const helpers = {
  uploadTestImage: () => {
    cy.uploadFile('flux.png', 'image/png');
  },

  selectImage: () => {
    cy.get('#svg_1').click({ force: true });
  },

  waitForProgress: (timeout = 5000) => {
    cy.waitForProgress(timeout);
  },

  waitForImageProcessing: (timeout = 15000) => {
    cy.waitForImageProcessing(timeout);
  },

  toggleGradient: (switchIndex = 0) => {
    cy.get('.ant-switch').eq(switchIndex).click();
  },

  assertElementAttribute: (selector: string, attribute: string, expectedValue: string) => {
    cy.get(selector).should('have.attr', attribute, expectedValue);
  },

  clickModalOk: () => {
    cy.get('button[class^="ant-btn"]').contains('OK').click();
  },
};

describe('Image manipulation functions', () => {
  beforeEach(() => {
    openFullResolutionEditor();
  });

  describe('Gradient operations', () => {
    it('should enable trace function when gradient is removed', () => {
      helpers.uploadTestImage();
      helpers.selectImage();
      cy.showPanel('objects');

      // Verify trace is initially disabled
      cy.get('#trace').should('have.attr', 'disabled');

      // Remove gradient
      helpers.toggleGradient();
      cy.contains('Threshold brightness', { timeout: 60000 }).should('exist');

      // Trace the image
      cy.get('#trace').click();
      const traced = '#svgcontent g.layer > path';

      cy.get(traced, { timeout: 60000 }).should('have.length', 1).click({ force: true });
      cy.get('#svgcontent g.layer > image').should('not.exist');
      cy.getElementTitle().contains('Layer 1 > Path');

      assertImageHash(traced, 'tracePath');
    });

    it('leaves the bitmap below two solid exterior contours with no internal cut lines', () => {
      assertExteriorContours();
    });

    it('commits an integer threshold and rejects an incomplete exponent', () => {
      helpers.uploadTestImage();
      cy.showPanel('objects');
      cy.get('[role="switch"][aria-label="Gradient"]').click();
      const field = () => cy.get('input[aria-label="Threshold brightness"]');

      field().should('have.value', '128').clear().type('55.7').blur();
      helpers.assertElementAttribute('#svg_1', 'data-threshold', '56');
      field().should('have.value', '56').clear().type('1e').blur();
      field().should('have.value', '56');
      helpers.assertElementAttribute('#svg_1', 'data-threshold', '56');
    });

    it('should change image when gradient is toggled', () => {
      helpers.uploadTestImage();
      cy.showPanel('objects');
      helpers.toggleGradient();

      // Verify initial state (no gradient)
      helpers.assertElementAttribute('#svg_1', 'data-threshold', '128');
      helpers.assertElementAttribute('#svg_1', 'data-shading', 'false');

      helpers.selectImage();
      cy.showPanel('objects');
      assertImageHash('#svg_1', 'withoutGradient');

      // Enable gradient
      helpers.toggleGradient();
      helpers.selectImage();
      helpers.assertElementAttribute('#svg_1', 'data-threshold', '254');
      helpers.assertElementAttribute('#svg_1', 'data-shading', 'true');

      assertImageHash('#svg_1', 'withGradient');
    });
  });

  describe('Image replacement and editing', () => {
    it('should replace image with another file', () => {
      helpers.uploadTestImage();
      cy.showPanel('objects');

      // Replace with new image
      cy.get('#replace_with').click();
      cy.get('#file-input').attachFile('map.jpg');
      helpers.waitForProgress(3000);

      helpers.selectImage();
      helpers.waitForImageProcessing();
      assertImageHash('#svg_1', 'replaceImage');
    });

    it('should apply grading adjustments', () => {
      helpers.uploadTestImage();
      helpers.waitForImageProcessing();
      helpers.selectImage();
      cy.showPanel('objects');

      // Open grading modal
      cy.get('#grading').click();
      cy.get('div.ant-modal').should('exist');
      helpers.waitForProgress();

      // Adjust grading curve
      cy.get('rect#1').trigger('mousedown', { clientX: 900, clientY: 125, force: true });
      cy.get('rect#1').should('have.attr', 'fill-opacity', '1').should('have.attr', 'y', '-3');

      cy.get('svg.curve-control-svg').trigger('mousemove', { clientX: 900, clientY: 325, force: true });
      cy.get('svg.curve-control-svg').trigger('mouseup');
      cy.get('rect#1').should('have.attr', 'fill-opacity', '1').should('have.attr', 'y', '197');

      helpers.clickModalOk();
      helpers.waitForProgress();
      cy.get('div.ant-modal').should('not.exist');
      assertImageHash('#svg_1', 'grading');
    });

    it('should crop image', () => {
      helpers.uploadTestImage();
      cy.showPanel('objects');

      cropFromBottom(-200);
    });

    it('should invert image colors', () => {
      helpers.uploadTestImage();
      cy.showPanel('objects');

      // Apply invert
      cy.get('#invert').click();
      helpers.waitForProgress(20000);

      helpers.selectImage();
      helpers.waitForImageProcessing();
      assertImageHash('#svg_1', 'invert');
    });
  });
});
