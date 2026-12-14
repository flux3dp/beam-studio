describe('to path 2.0', () => {
  const drawText = () => {
    cy.clickToolBtn('Text');
    cy.get('svg#svgcontent').realClick({ x: 100, y: 100 });
    // Wait for text element to be created
    cy.get('#svg_1').should('exist');
    cy.inputText('123');
    cy.getElementTitle().should('have.text', 'Layer 1 > Text');
    cy.showPanel('objects');
    cy.get('div#object-panel').should('exist');
    cy.get('.ant-select-selection-item[title="Font"]').click();
    cy.get('.ant-select-item-option-content img[alt="Mr Bedfort"]').click();
    cy.get('#svg_1').should('have.attr', 'font-family').and('eq', "'Mr Bedfort'");
    cy.get('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').should('not.exist');
    cy.get('#x_position').clear().type('100{enter}');
    cy.inputValueCloseTo('#x_position', 100, 0.01);
    cy.get('#svg_1').should(($text) => expect(Number($text.attr('x'))).to.be.closeTo(1010, 12));
    cy.get('#y_position').clear().type('50{enter}');
    cy.inputValueCloseTo('#y_position', 50, 0.01);
    cy.get('#svg_1', { timeout: 15000 }).invoke('attr', 'y').should('be.closeTo', 703, 3);
  };

  const checkConsoleLog = () => {
    cy.get('@log')
      .invoke('getCalls')
      .each((call: any) => {
        call.args.forEach((arg) => {
          if (arg) expect(arg.toString()).not.contain('Unable to handle font');
        });
      });
  };

  // Font metrics shift the glyph origin across platforms. Check the actual outlines,
  // including the counters in the substituted glyphs, independently of that translation.
  const verifyOutline = (width: number, height: number, length: number, contours: number) => {
    cy.get<SVGPathElement>('path#svg_2').should(($path) => {
      const path = $path[0];
      const box = path.getBBox();

      expect(box.width).to.be.closeTo(width, 1);
      expect(box.height).to.be.closeTo(height, 1);
      expect(path.getTotalLength()).to.be.closeTo(length, 2);
      expect(path.getAttribute('d')!.match(/[Mm]/g)).to.have.length(contours);
    });
  };

  beforeEach(() => {
    cy.landingEditor();
    drawText();
    cy.window().then((win) => cy.spy(win.console, 'log').as('log'));
  });

  it('to path', () => {
    cy.get('#to_path').click();
    cy.get('#svg_2', { timeout: 60000 }).should('exist').click({ force: true });
    cy.getElementTitle().should('have.text', 'Layer 1 > Path');
    checkConsoleLog();
    verifyOutline(257.38, 180.8, 1972.1, 3);
  });

  it('replace text', () => {
    cy.get('#svg_1')
      .should('exist')
      .then(($text) => {
        $text.children('tspan')[0].innerHTML = 'hello你好';
      });
    cy.get('#to_path').click();
    cy.contains("This font can't display 你, 好.", { timeout: 60000 }).should('contain.text', '思源黑體 TC');
    cy.contains('Confirm').click();
    cy.get('#svg_2', { timeout: 60000 }).should('exist').click({ force: true });
    cy.getElementTitle().should('have.text', 'Layer 1 > Path');
    checkConsoleLog();
    verifyOutline(840.72, 184, 6326.4, 23);
  });

  it('weld text', () => {
    cy.get('#letter_spacing').clear().type('1.5{enter}');
    cy.get('#svg_1').should('have.attr', 'letter-spacing').and('eq', '1.5em');
    cy.get('#weld').click();
    cy.get('#svg_2', { timeout: 60000 }).should('exist').click({ force: true });
    cy.getElementTitle().should('have.text', 'Layer 1 > Path');
    checkConsoleLog();
    verifyOutline(857.36, 180.8, 1972.1, 3);
  });
});
