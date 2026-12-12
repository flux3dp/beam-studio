describe('Generator projects', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.clickToolBtn('Generator', false);
  });

  it('narrows broad searches inside a category and keeps the query on return', () => {
    const search = 'input[aria-label="Search tools or projects"]';

    cy.get(search).type('G3');
    cy.get('[data-family]').should('have.length', 3);
    cy.get('[data-family="play"]').click();
    cy.get('[data-project]').should('have.length', 1).and('have.attr', 'data-project', 'G39');
    cy.get('button[aria-label="All categories"]').click();
    cy.get(search).should('have.value', 'G3');
    cy.get('[data-family="play"]').should('have.focus');
  });

  it('aligns count and mm fields even when one has an error', () => {
    cy.get('input[aria-label="Search tools or projects"]').type('G24{enter}');
    cy.get('[data-plan="G24"] [data-operation="cut"]').should('be.visible');

    const checkPair = () =>
      cy.get('[data-generator-project="G24"]').should(($dialog) => {
        const count = $dialog.find('#project-tubes')[0].getBoundingClientRect();
        const opening = $dialog.find('#project-opening').closest('.ant-input-affix-wrapper')[0].getBoundingClientRect();

        expect(count.height).to.equal(36);
        expect(opening.height).to.equal(count.height);
        expect(opening.top).to.equal(count.top);
      });

    checkPair();
    cy.get('#project-tubes').clear().type('0').should('have.attr', 'aria-invalid', 'true');
    cy.get('.ant-modal-footer .ant-btn-primary').should('be.disabled');
    cy.get('[data-plan="G24"]').should('contain.text', 'Tubes').and('contain.text', 'Enter 1 to 8');
    checkPair();
  });

  it('rebuilds the board, imports all ten tokens and undoes the whole set', () => {
    cy.contains('.ant-segmented-item', 'By project').click();
    cy.get('[data-family="play"]').click();
    cy.get('[data-project]').should('have.length', 6);
    cy.get('[data-project="G40"]').click();
    const preview = '[data-plan="G40"] [data-operation="cut"]';
    const submit = '.ant-modal-footer .ant-btn-primary';

    cy.get(preview)
      .invoke('attr', 'd')
      .then((original) => {
        cy.get('#project-cell').clear().type('22');
        cy.get(submit).should('be.disabled');
        cy.get(preview).should('not.exist');
        cy.get('#project-cell').clear().type('44').should('have.value', '44');
        cy.get(preview).should('have.attr', 'd').and('not.equal', original);
      });
    cy.get(submit).should('be.enabled').click();
    cy.get('[data-generator-project]').should('not.exist');
    cy.get('#svgcontent g > title')
      .should('contain.text', 'Tic-tac-toe - Cut')
      .and('contain.text', 'Tic-tac-toe - Engrave');
    cy.get('#svgcontent path').should('have.length', 29);
    cy.get('[title^="Undo ("]').should('be.visible').click();
    cy.get('#svgcontent path').should('not.exist');
  });
});
