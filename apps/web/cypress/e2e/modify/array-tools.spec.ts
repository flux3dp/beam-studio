describe('array tools', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  const applyArray = () => {
    cy.clickToolBtn('Cursor');
    cy.get('svg#svgcontent').trigger('mousedown', -10, -10, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 400, 400, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.showPanel('objects');
    cy.get('#array').click();
    // Rebuilding the bitmap preview must not blur a partially edited field.
    cy.findByTestId('column').should('be.visible').clear().should('have.focus').and('have.value', '').type('2').blur();
    cy.findByTestId('row').clear().should('have.focus').type('2').blur();
    cy.findByTestId('dx').clear().should('have.focus').type('100').blur();
    cy.findByTestId('dy').clear().should('have.focus').type('150').blur();
    cy.findByTestId('column').should('have.value', '2');
    cy.findByTestId('row').should('have.value', '2');
    cy.get('button[aria-describedby="array-status"]').should('be.enabled').click();
    // Wait for modal to close
    cy.findByTestId('column').should('not.exist');
  };

  it('image', () => {
    cy.uploadImage('flux.png');
    applyArray();
    cy.getElementTitle().should('have.text', 'Multiple Objects');
    cy.get('g[data-tempgroup="true"]').children('use[data-bitmap="1"]').should('have.length', 4);
    cy.get('#svg_defs symbol[data-bitmap="1"] image').should('have.length', 1);
  });

  it('geometry', () => {
    cy.clickToolBtn('Polygon');
    cy.get('svg#svgcontent').trigger('mousedown', 50, 50, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('exist');
    applyArray();
    cy.getElementTitle().should('have.text', 'Multiple Objects');
    cy.get('g[data-tempgroup="true"]').children('polygon').should('have.length', '4');
  });

  it('path', () => {
    cy.clickToolBtn('Line');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('exist');
    applyArray();
    cy.getElementTitle().should('have.text', 'Multiple Objects');
    cy.get('g[data-tempgroup="true"]').children('line').should('have.length', '4');
  });

  it('text', () => {
    cy.clickToolBtn('Text');
    cy.get('svg#svgcontent').realClick({ x: 10, y: 20 });
    // Wait for text element to be created
    cy.get('#svg_1').should('exist');
    cy.inputText('Test Array');
    applyArray();
    cy.getElementTitle().should('have.text', 'Multiple Objects');
    cy.get('g[data-tempgroup="true"]').children('text').should('have.length', '4');
  });

  it('group', () => {
    cy.uploadImage('flux.png');
    // Create ellipse
    cy.clickToolBtn('Ellipse');
    cy.get('svg#svgcontent').trigger('mousedown', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 300, 300, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_2').should('exist');
    // Select both
    cy.get('svg#svgcontent').trigger('mousedown', 50, 50, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 600, 600, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.showPanel('objects');
    cy.get('#group').click();
    applyArray();
    cy.getElementTitle().should('have.text', 'Multiple Objects');
    // Verify 4 groups were created, each containing an image and ellipse
    cy.get('g[data-tempgroup="true"]').children('g').should('have.length', '4');
    cy.get('g[data-tempgroup="true"] > g').each(($group) => {
      expect($group.find('use[data-bitmap="1"]')).to.have.length(1);
      expect($group.find('ellipse')).to.have.length(1);
    });
    cy.get('#svg_defs symbol[data-bitmap="1"] image').should('have.length', 1);
    cy.get('#svgcontent ellipse').should('have.length', '4');
  });

  it('multiselect', () => {
    cy.clickToolBtn('Line');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.clickToolBtn('Polygon');
    cy.get('svg#svgcontent').trigger('mousedown', 50, 50, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_2').should('exist');
    applyArray();
    cy.getElementTitle().should('have.text', 'Multiple Objects');
    cy.get('g[data-tempgroup="true"]', { timeout: 3000 }).children('line').should('have.length', '4');
    cy.get('g[data-tempgroup="true"]', { timeout: 3000 }).children('polygon').should('have.length', '4');
  });
});
