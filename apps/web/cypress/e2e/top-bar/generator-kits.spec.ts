describe('Assembly Lab generator kits', () => {
  const start = () =>
    cy.landingEditor({
      onBeforeLoad(win) {
        win.localStorage.setItem('host', '127.0.0.1');
        win.localStorage.setItem('port', '1');
      },
    });
  const house = '#svgcontent g.layer[data-recipe-kit]';
  const inspect = () => {
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-assembly', { timeout: 20000 }).click();
    cy.get('[data-assembly-part*="/recipe/"]').should('have.length', 7);
    cy.get('[data-instance]').should('have.length', 7);
    cy.get('#assembly-fit-status', { timeout: 15000 }).should('have.text', 'No interference');
  };

  it('undoes the entire seven-piece house and reopens its saved assembly from the downloaded .beam', function () {
    const filename = 'house-kit-' + Date.now();
    const path = 'cypress/downloads/' + filename + '.beam';

    start();
    cy.document().then((doc) => {
      if (!doc.createElement('canvas').getContext('webgl2')) this.skip();
    });
    cy.clickToolBtn('Generator', false);
    cy.get('input[aria-label="Search tools or projects"]').type('G52{enter}');
    cy.get('[data-generator-project="G52"]').should('be.visible');
    cy.get('.ant-modal-footer .ant-btn-primary').should('be.enabled').click();
    cy.get(house).should('have.length', 1);
    cy.get('[title^="Undo ("]').click();
    cy.get(house).should('not.exist');
    cy.get('[title^="Redo ("]').click();
    cy.get(house).should('have.length', 1);
    inspect();
    cy.get('button[aria-label="Rename assembly"]').click();
    cy.get('input[aria-label="Rename assembly"]').clear().type('Studio house{enter}');
    cy.get('#topbar-design').click();
    cy.get('button[data-tool="save"]').click();
    cy.get('.ant-modal input')
      .should('be.focused')
      .clear()
      .type(filename + '{enter}');
    cy.readFile(path, null).should((bytes) => expect(bytes.length).to.be.greaterThan(0));
    start();
    cy.get('input[data-file-input="import_image"]').first().selectFile(path, { force: true });
    cy.get(house).should('have.length', 1);
    inspect();
    cy.get('#assembly-select option:selected').should('have.text', 'Studio house');
    cy.task('deleteFile', path, { log: false });
  });
});
