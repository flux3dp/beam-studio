describe('One-step ordering of a continuous object selection', () => {
  const row = '[role="tree"] [aria-level="2"]';
  const selected = row + '[aria-selected="true"]';
  const entry = (name: string) => cy.contains(row, name);
  const actions = (name: string) => entry(name).find('button[aria-haspopup="menu"]').click({ force: true });
  const command = (name: string) => cy.contains('[role="menuitem"]:visible', name);
  const order = (...names: string[]) => {
    cy.get(row).should(($rows) => {
      expect(Array.from($rows, (el) => el.textContent?.trim())).to.deep.equal(names);
    });
  };
  const artworkOrder = (...names: string[]) => {
    cy.get('#svgcontent > g.layer > rect').should(($rects) => {
      expect(Array.from($rects, (el) => el.id)).to.deep.equal(names);
    });
  };

  beforeEach(() => {
    cy.landingEditor();
    cy.get('#svgcontent > g.layer')
      .first()
      .then(($layer) => {
        for (const [i, id] of ['base', 'sun', 'peak', 'ribbon'].entries()) {
          $layer[0].insertAdjacentHTML(
            'beforeend',
            '<rect id="' +
              id +
              '" data-object-name="' +
              id +
              '" x="' +
              (1400 + i * 410) +
              '" y="800" width="280" height="410" fill="#295073"/>',
          );
        }
      });
    cy.get('#left-ObjectList').click();
    order('ribbon', 'peak', 'sun', 'base');
  });

  it('brings both rows forward, retains the selection and stops at the front edge', () => {
    entry('sun').click();
    entry('peak').click({ shiftKey: true });
    actions('peak');
    command('Bring Forward').click();
    order('peak', 'sun', 'ribbon', 'base');
    cy.get(selected).should('have.length', 2);
    actions('sun');
    command('Bring Forward').should('have.class', 'ant-dropdown-menu-item-disabled');
    cy.get('body').type('{esc}');
    cy.get('body').type('{esc}');
    cy.get(selected).should('not.exist');
    artworkOrder('base', 'ribbon', 'sun', 'peak');
    cy.get('[title^="Undo ("]').first().click();
    artworkOrder('base', 'sun', 'peak', 'ribbon');
    cy.get('[title^="Redo ("]').first().click();
    artworkOrder('base', 'ribbon', 'sun', 'peak');
  });

  it('uses the same block for the canvas menu with the opposite selection direction', () => {
    entry('peak').click();
    entry('sun').click({ shiftKey: true });
    cy.get('#sun').rightclick({ force: true });
    cy.get(selected).should('have.length', 2);
    command('Send Backward').click();
    order('ribbon', 'base', 'peak', 'sun');
    cy.get(selected).should('have.length', 2);
    cy.get('body').type('{esc}');
    cy.get(selected).should('not.exist');
    artworkOrder('sun', 'peak', 'base', 'ribbon');
  });

  for (const ids of [
    ['sun', 'peak', 'ribbon'],
    ['ribbon', 'peak', 'sun'],
  ]) {
    it('preserves three successive canvas picks starting at ' + ids[0], () => {
      cy.get('#' + ids[0]).click({ force: true });
      cy.get(selected).should('have.length', 1);
      cy.get('#' + ids[1]).click({ force: true, shiftKey: true });
      cy.get(selected).should('have.length', 2);
      cy.get('#' + ids[2]).click({ force: true, shiftKey: true });
      cy.get(selected).should('have.length', 3);
      order('ribbon', 'peak', 'sun', 'base');
      cy.get('#peak').rightclick({ force: true });
      command('Send Backward').click();
      order('base', 'ribbon', 'peak', 'sun');
      cy.get('body').type('{esc}');
      artworkOrder('sun', 'peak', 'ribbon', 'base');
      cy.get('[title^="Undo ("]').first().click();
      artworkOrder('base', 'sun', 'peak', 'ribbon');
      cy.get('[title^="Redo ("]').first().click();
      artworkOrder('sun', 'peak', 'ribbon', 'base');
    });
  }

  it('does not move just one object when the selection skips a row', () => {
    entry('ribbon').click();
    entry('sun').click(Cypress.platform === 'darwin' ? { metaKey: true } : { ctrlKey: true });
    cy.get(selected).should('have.length', 2);
    actions('sun');
    command('Send Backward').should('have.class', 'ant-dropdown-menu-item-disabled');
    command('Bring Forward').should('have.class', 'ant-dropdown-menu-item-disabled');
    order('ribbon', 'peak', 'sun', 'base');
  });
});
