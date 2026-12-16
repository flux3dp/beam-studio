describe('verify copy/paste behaviors', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  const copyAndPaste = () => {
    cy.get('#svg_1').should('exist');
    cy.get('#svg_1').realClick({ button: 'right' });
    // Wait for context menu to appear
    cy.get('.ant-dropdown').should('be.visible');

    cy.get('.ant-dropdown-menu-item').contains('Copy').click();
    cy.get('#svg_1').realClick({ button: 'right' });
    cy.get('.ant-dropdown-menu-item').contains('Paste').click();
    cy.get('#svg_2').should('exist');
  };

  it('image', () => {
    cy.uploadImage('flux.png');
    copyAndPaste();
    cy.get('#svg_defs symbol[data-bitmap="1"]').should('have.length', 1).then(($source) => {
      const ref = `#${$source.attr('id')}`;
      cy.get('g.layer use[data-bitmap="1"]').should('have.length', 2).each(($placement) => {
        expect($placement.attr('xlink:href')).to.eq(ref);
      });
    });
  });

  it('geometry', () => {
    cy.clickToolBtn('Polygon');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    copyAndPaste();
    cy.get('g.layer').find('polygon').should('have.length', '2');
  });

  it('path', () => {
    cy.clickToolBtn('Line');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('exist');
    // Only undecided browsers show a retention prompt over the line on first edit.
    cy.get('body').then(($body) => {
      if ($body.find('[data-testid="retention-choice"]').length) {
        cy.contains('[data-testid="retention-choice"] button', 'Skip on this browser').click();
        cy.get('[data-testid="retention-choice"]').should('not.exist');
      }
    });
    copyAndPaste();
    cy.get('g.layer').find('line').should('have.length', '2');
  });

  it('text', () => {
    cy.clickToolBtn('Text');
    cy.get('svg#svgcontent').realClick({ x: 10, y: 20 });
    // Wait for text input to be ready
    cy.get('#svg_1').should('exist');
    cy.inputText('Test Copy And Paste');
    // Wait for text to be rendered
    cy.get('#svg_1').should('contain.text', 'Test Copy And Paste');
    copyAndPaste();
    cy.get('g.layer').find('text').should('have.length', '2');
  });
});
