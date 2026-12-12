export {};

const label = 'Preprocessing Engine 2.0';
const upgrade = () =>
  cy.landingEditor({
    onBeforeLoad(win) {
      const previous = JSON.parse(win.localStorage.getItem('beambox-preference') || '{}');

      delete previous['svg-preprocessing'];
      win.localStorage.setItem('beambox-preference', JSON.stringify(previous));
      win.localStorage.setItem('last-installed-version', 'web');
    },
  });

const expectSaved = (value: boolean) =>
  cy.window().should((win) => {
    const saved = JSON.parse(win.localStorage.getItem('beambox-preference') || '{}');

    expect(saved['svg-preprocessing']).to.eq(value);
  });

const openEditorSettings = () => {
  // File opens a portal. Its items are siblings of the root menu in the current web layout.
  cy.get('button[aria-label="Main menu"]').click();
  cy.contains('.szh-menu__item--submenu', /^File$/).click();
  cy.contains('.szh-menu__item', 'Preferences').click();
  cy.goToSettingsCategory('Editor');
  cy.get('#svg-preprocessing').scrollIntoView().should('be.visible');
};

describe('SVG preprocessing preference', () => {
  it('starts a fresh local profile enabled without an upgrade dialog', () => {
    cy.landingEditor({
      onBeforeLoad(win) {
        win.localStorage.removeItem('beambox-preference');
        win.localStorage.removeItem('last-installed-version');
      },
    });
    expectSaved(true);
    cy.contains('.ant-modal-title', label).should('not.exist');
    openEditorSettings();
    cy.get('#svg-preprocessing').should('have.attr', 'aria-checked', 'true').click();
    cy.applySettings();
    expectSaved(false);
    cy.reload();
    cy.get('#topbar-go').should('exist');
    expectSaved(false);
    cy.contains('.ant-modal-title', label).should('not.exist');
  });

  it('dismisses an upgrade safely, asks once, and applies only saved settings', () => {
    upgrade();
    cy.contains('.ant-modal-title', label).should('be.visible');
    cy.contains('Some SVG files may look slightly different after import.').should('be.visible');
    cy.contains('Preferences → Editor → Performance').should('be.visible');
    expectSaved(false);
    cy.contains('button', 'Keep Current').focus().type('{esc}');
    cy.contains('.ant-modal-title', label).should('not.exist');
    cy.reload();
    cy.get('#topbar-go').should('exist');
    expectSaved(false);
    openEditorSettings();
    cy.get('#svg-preprocessing').should('have.attr', 'aria-checked', 'false').click();
    expectSaved(false);
    cy.contains('.ant-modal-footer button', 'Cancel').click();
    cy.get('#svg-preprocessing').should('not.exist');
    openEditorSettings();
    cy.get('#svg-preprocessing').should('have.attr', 'aria-checked', 'false').click();
    cy.applySettings();
    expectSaved(true);
  });

  it('enables the upgrade only after an explicit choice and remembers it on reload', () => {
    upgrade();
    cy.contains('.ant-modal-title', label).should('be.visible');
    expectSaved(false);
    cy.contains('.ant-modal-footer button', 'Enable').click();
    expectSaved(true);
    cy.reload();
    cy.get('#topbar-go').should('exist');
    cy.contains('.ant-modal-title', label).should('not.exist');
    openEditorSettings();
    cy.get('#svg-preprocessing').should('have.attr', 'aria-checked', 'true');
  });
});
