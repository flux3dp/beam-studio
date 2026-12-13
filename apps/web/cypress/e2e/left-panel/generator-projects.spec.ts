describe('Generator projects', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.clickToolBtn('Generator', false);
  });

  it('loads a distinct illustration for every project in the packaged gallery', () => {
    const seen = new Set<string>();

    cy.contains('.ant-segmented-item', 'By project').click();
    cy.get('[data-family]')
      .should('have.length', 10)
      .then(($buttons) => {
        const categories = $buttons.toArray().map((button) => button.dataset.family);

        for (const id of categories) {
          cy.get(`[data-family="${id}"]`).click();
          cy.get('[data-project]').each(($button) => {
            const project = $button.attr('data-project')!;

            cy.wrap($button)
              .find('img')
              .scrollIntoView()
              .should(($image) => {
                expect($image).to.have.attr('src', `core-img/generators/samples/${project}.webp`);
                expect($image[0].naturalWidth).to.be.greaterThan(0);
              });
            seen.add(project);
          });
          cy.get('button[aria-label="All categories"]').click();
        }
      });
    cy.then(() => expect(seen.size).to.equal(52));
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
    cy.get('.ant-modal-footer .ant-btn-primary').should('be.enabled');
    cy.contains('[data-generator-project="G24"] .ant-segmented-item', 'Material').click();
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

  it('keeps reset reachable on a phone and focuses the form after confirmation', () => {
    cy.get('input[aria-label="Search tools or projects"]').type('G24{enter}');
    cy.contains('.ant-modal-footer button', 'Reset to default').should('be.disabled');
    cy.get('#project-tubes').clear().type('5');
    cy.viewport(360, 760);

    const reset = '.ant-modal-footer button[aria-label="Reset to default"]';
    const confirmation = 'Reset the current settings to their defaults?';

    cy.get(reset).should('be.visible').and('be.enabled').click();
    cy.contains('.ant-modal-content', confirmation).contains('button', 'Cancel').click();
    cy.get(reset).should('have.focus');
    cy.get('#project-tubes').should('have.value', '5');
    cy.get(reset).click();
    cy.contains('.ant-modal-content', confirmation).contains('button', 'Reset to default').click();
    cy.get('#project-tubes').should('have.value', '3').and('have.focus');
    cy.get(reset).should('be.disabled');
    cy.get('.ant-modal-footer .ant-btn-primary').should('be.enabled');
  });

  it('rebuilds the board, imports all ten tokens and undoes the whole set', () => {
    cy.contains('.ant-segmented-item', 'By project').click();
    cy.get('[data-family="play"]').click();
    cy.get('[data-project]').should('have.length', 6);
    cy.get('[data-project="G40"]').click();
    cy.get('[data-plan="G40"] canvas').should('be.visible');
    cy.contains('[data-generator-project="G40"] .ant-segmented-item', 'Material').click();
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
