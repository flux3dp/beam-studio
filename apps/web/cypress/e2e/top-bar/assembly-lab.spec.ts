describe('Assembly Lab', () => {
  const layer = '#svgcontent g.layer';
  const entry = '#preview-assembly';
  const tile = '[data-assembly-part]';
  const placed = '[data-instance]';
  const fit = '#assembly-fit-status';
  const chooser = 'button[aria-label^="Choose canvas:"]';
  const addPart = (selector: string) => {
    cy.get(selector)
      .first()
      .then(($layer) => {
        $layer[0].insertAdjacentHTML(
          'beforeend',
          '<rect x="100" y="100" width="800" height="500" fill="none" stroke="#333"/>',
        );
      });
  };

  beforeEach(function () {
    cy.landingEditor({
      onBeforeLoad(win) {
        win.localStorage.setItem('host', '127.0.0.1');
        win.localStorage.setItem('port', '1');
      },
    });
    cy.document().then((doc) => {
      if (!doc.createElement('canvas').getContext('webgl2')) this.skip();
    });
    addPart(layer);
  });

  it('finds sources on all canvases, hides the lab for engraving alone and accepts a new closed cut', () => {
    cy.get(chooser).click();
    cy.get('button[aria-label="New Canvas"]:visible').click();
    cy.get(chooser).should('have.attr', 'aria-expanded', 'false');
    cy.get(layer + '[data-canvas-id]')
      .first()
      .then(($layer) => {
        $layer[0].insertAdjacentHTML(
          'beforeend',
          '<ellipse cx="100" cy="100" rx="40" ry="40" fill="#555" stroke="none"/>',
        );
      });
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-thickness').should('be.enabled');
    cy.get(entry).should('not.exist');
    cy.get('#topbar-design').click();
    addPart(layer + '[data-canvas-id]');
    cy.get('#topbar-path-preview').click();
    cy.get(entry, { timeout: 20000 }).click();
    cy.get('#assembly-lab details').should('have.length', 2);
    cy.get(tile).should('have.length', 2);
    cy.get('#preview-canvas').should('not.exist');
    cy.get('#preview-3d').click();
    cy.get('#preview-canvas').should('be.enabled');
  });

  it('shows actual interference, supports undo and keeps independent assemblies across mode changes', () => {
    cy.get('#topbar-path-preview').click();
    cy.get(entry, { timeout: 20000 }).click();
    cy.get(tile).click();
    cy.get(tile).click();
    cy.get(placed).should('have.length', 2);
    cy.get(fit, { timeout: 15000 }).should('have.text', 'No interference');
    cy.get('#assembly-lab input[aria-label="X"]').clear().type('0').blur();
    cy.get(fit).should('have.text', 'Interference · 1');
    cy.get('#assembly-undo').click();
    cy.get(fit).should('have.text', 'No interference');
    cy.get('#assembly-new').click();
    cy.get('input[aria-label="Rename assembly"]').clear().type('Second{enter}');
    cy.get(placed).should('not.exist');
    cy.get('#assembly-select').select('Assembly 1');
    cy.get(placed).should('have.length', 2);
    cy.get('#preview-3d').click();
    cy.get(entry).click();
    cy.get(placed).should('have.length', 2);
    cy.get('#topbar-design').click();
    cy.get(layer + ' rect')
      .should('have.length', 1)
      .and('have.attr', 'width', '800');
  });
});
