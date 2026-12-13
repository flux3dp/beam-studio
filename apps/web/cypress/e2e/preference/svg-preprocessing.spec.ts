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

  it('enables an upgraded profile without asking and only applies saved changes', () => {
    upgrade();
    expectSaved(true);
    cy.contains('.ant-modal-title', label).should('not.exist');
    openEditorSettings();
    cy.get('#svg-preprocessing').should('have.attr', 'aria-checked', 'true').click();
    expectSaved(true);
    cy.contains('.ant-modal-footer button', 'Cancel').click();
    cy.get('#svg-preprocessing').should('not.exist');
    openEditorSettings();
    cy.get('#svg-preprocessing').should('have.attr', 'aria-checked', 'true').click();
    cy.applySettings();
    expectSaved(false);
  });

  it('keeps a saved off choice without starting a worker or asking again', () => {
    const workers: string[] = [];

    cy.landingEditor({
      onBeforeLoad(win) {
        win.Worker = new Proxy(win.Worker, {
          construct(target, args) {
            if (String(args[0]).includes('svg-preprocessing/worker.mjs')) workers.push(String(args[0]));

            return Reflect.construct(target, args);
          },
        });
      },
    });
    expectSaved(false);
    cy.contains('.ant-modal-title', label).should('not.exist');
    openEditorSettings();
    cy.get('#svg-preprocessing').should('have.attr', 'aria-checked', 'false');
    cy.then(() => expect(workers).to.be.empty);
    cy.get('#svg-preprocessing').click();
    cy.applySettings();
    expectSaved(true);
    cy.reload();
    cy.get('#topbar-go').should('exist');
    expectSaved(true);
    cy.contains('.ant-modal-title', label).should('not.exist');
  });
});
