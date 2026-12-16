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

  clickModalOk: () => {
    cy.get('button.ant-btn').contains('OK').click({ force: true });
  },

  assertElementAttribute: (selector: string, attribute: string, expectedValue: string) => {
    cy.get(selector).should('have.attr', attribute, expectedValue);
  },
};

describe('Mobile Image Tools', () => {
  beforeEach(() => {
    cy.viewport('iphone-xr');
    openFullResolutionEditor();
  });

  describe('Gradient Operations', () => {
    it('should enable trace function when gradient is removed', () => {
      cy.uploadImage('flux.png');

      // Remove gradient to enable trace
      cy.get('#gradient').should('exist').click({ force: true });
      cy.get('#threshold').should('exist');

      // Trace the image
      cy.get('#trace').should('exist').click({ force: true });
      const traced = '#svgcontent g.layer > path';

      cy.get(traced, { timeout: 60000 }).should('have.length', 1).click({ force: true });
      cy.get('#svgcontent g.layer > image').should('not.exist');
      cy.getElementTitle().contains('Layer 1 > Path');

      assertImageHash(traced, 'tracePath');
    });

    it('leaves the bitmap below two solid exterior contours with no internal cut lines', () => {
      assertExteriorContours(true);
    });

    it('should toggle gradient settings on image', () => {
      helpers.uploadTestImage();

      cy.get('#gradient button').should('have.attr', 'aria-checked', 'true');

      // Disable gradient
      cy.get('#gradient').click({ force: true });
      helpers.assertElementAttribute('#svg_1', 'data-threshold', '128');
      helpers.assertElementAttribute('#svg_1', 'data-shading', 'false');
      assertImageHash('#svg_1', 'withoutGradient');
      cy.get('#gradient button').should('have.attr', 'aria-checked', 'false');

      // Re-enable gradient
      cy.get('#gradient').click({ force: true });
      helpers.assertElementAttribute('#svg_1', 'data-threshold', '254');
      helpers.assertElementAttribute('#svg_1', 'data-shading', 'true');
      assertImageHash('#svg_1', 'withGradient');
      cy.get('#gradient button').should('have.attr', 'aria-checked', 'true');
    });
  });

  describe('Image Editing Operations', () => {
    it('should replace image with another file', () => {
      helpers.uploadTestImage();

      // Capture original href and nest all subsequent operations
      cy.get('#svg_1')
        .invoke('attr', 'origImage')
        .then((origImage) => {
          // Replace with new image
          cy.get('#replace_with').click({ force: true });
          cy.get('#file-input').attachFile('map.jpg');
          helpers.waitForProgress();

          // Wait until href actually changes (Cypress will retry this assertion)
          cy.get('#svg_1').invoke('attr', 'origImage').should('not.equal', origImage);

          // Verify replacement hash
          helpers.selectImage();
          assertImageHash('#svg_1', 'replaceImage');
        });
    });

    it('should adjust image brightness', () => {
      helpers.uploadTestImage();

      // Open grading modal
      cy.get('#grading').click({ force: true });
      cy.get('.ant-modal-content').should('exist');
      cy.waitForImageProcessing();

      // Adjust brightness value
      cy.get('[class*="_-_-packages-core-src-web-app-components-dialogs-image-index-module__field--"]').should('exist');
      cy.get('.ant-modal-content .ant-input-number-input').eq(0).type('25{enter}');

      // Apply changes
      helpers.clickModalOk();
      helpers.waitForProgress();
      cy.get('.ant-modal-content').should('not.exist');

      // Verify result
      assertImageHash('#svg_1', 'brightness');
    });

    it('should crop image area', () => {
      helpers.uploadTestImage();

      cropFromBottom(-100);
    });

    it('should invert image colors', () => {
      helpers.uploadTestImage();

      // Apply invert
      cy.get('#invert').click({ force: true });
      helpers.waitForProgress(10000);
      cy.waitForImageProcessing();

      // Verify result
      helpers.selectImage();
      assertImageHash('#svg_1', 'invert');
    });
  });
});
