describe('mobile landing', () => {
  beforeEach(() => {
    cy.viewport('iphone-xr');
    cy.landingEditor({
      onBeforeLoad(win) {
        Object.defineProperty(win.navigator, 'maxTouchPoints', { value: 1 });
      },
    });
  });

  it('check gesture tutorial', () => {
    cy.findByTestId('drawer-menu-trigger').click();
    cy.contains('.ant-drawer-body button', 'Help').click();
    cy.contains('.ant-drawer-body button', 'Touch Gestures').click();
    // Gesture Tutorial
    cy.get('img[src="img/touch-drag.svg"]').should('exist');
    cy.get('button.ant-btn').contains('Next').click();
    cy.get('img[src="img/touch-zoom.svg"]').should('exist');
    cy.get('button.ant-btn').contains('Next').click();
    cy.get('source[src="video/touch-select.webm"]').should('exist');
    cy.get('button.ant-btn').contains('Next').click();
    cy.get('source[src="video/touch-multiselect.webm"]').should('exist');
    cy.get('button.ant-btn').contains('Next').click();
    cy.get('source[src="video/touch-contextmenu.webm"]').should('exist');
    cy.get('button.ant-btn').contains('Done').click();
  });
});
