describe('select tools', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  function selectAndVerifyTool(tool, clickPosition, text) {
    cy.clickToolBtn(tool);
    cy.get('svg#svgcontent').realClick(clickPosition);

    if (text) cy.inputText(text);

    cy.get('#svg_1').should('exist');
  }

  it('select', () => {
    selectAndVerifyTool('Text', { x: 100, y: 200 }, 'TEST SELECT');

    cy.clickToolBtn('Cursor');
    cy.contains('button', 'Skip on this browser').click();
    cy.get('#svg_1').realClick();
    cy.getElementTitle().should('have.text', 'Layer 1 > Text');
  });

  it('multi select', () => {
    const drawShape = (tool: string, start: Record<'x' | 'y', number>, end: Record<'x' | 'y', number>) => {
      cy.clickToolBtn(tool);
      cy.get('svg#svgcontent')
        .trigger('mousedown', start.x, start.y, { force: true })
        .trigger('mousemove', end.x, end.y, { force: true })
        .trigger('mouseup', { force: true });
    };

    drawShape('Rectangle', { x: 100, y: 170 }, { x: 140, y: 210 });
    drawShape('Ellipse', { x: 200, y: 220 }, { x: 230, y: 250 });

    cy.get('#svg_1').should('exist');
    cy.get('#svg_2').should('exist');

    cy.clickToolBtn('Cursor');
    cy.getMenuItem(['Edit'], 'Select All').click();

    cy.findAllByText('Multiple Objects').should('exist');
    cy.get('[data-tempgroup="true"]').should('exist');
    cy.get('[data-tempgroup="true"]').children().should('have.length', 2);
    cy.get('[data-tempgroup="true"]').children().first().should('have.id', 'svg_1');
    cy.get('[data-tempgroup="true"]').children().last().should('have.id', 'svg_2');
  });

  it('select rotate', () => {
    cy.clickToolBtn('Element', false);
    cy.get('button[id="basic/icon-triangle"]').click();
    cy.get('.ant-drawer-header button[aria-label="Close"]').click();
    cy.get('.ant-drawer').should('not.exist');
    cy.get('#svg_1').click();

    cy.get('#svg_1').then(($shape) => {
      const { x, y, width, height } = $shape[0].getBoundingClientRect();
      const rotateAndVerify = (dx: number, dy: number, angle: number) => {
        cy.get('circle#selectorGrip_rotate')
          .trigger('mousedown', { which: 1, force: true })
          .trigger('mousemove', {
            which: 1,
            pageX: x + width / 2 + dx,
            pageY: y + height / 2 + dy,
            shiftKey: true,
            force: true,
          })
          .trigger('mouseup', { force: true });
        cy.get('#svg_1')
          .invoke('attr', 'transform')
          .should('include', 'rotate(' + angle + ' ');
      };

      rotateAndVerify(80, -80, 45);
      rotateAndVerify(80, 0, 90);
      rotateAndVerify(80, 80, 135);
      rotateAndVerify(0, 80, -180);
    });
  });
});
