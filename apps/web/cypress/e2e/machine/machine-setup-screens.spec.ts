// Release-test sheet (機器設定 分類):
// 從「機器」選單 >「新增機器…」去測試 BB2 機器設定畫面、Ador 機器設定畫面是否正確
//
// These setup screens render entirely client-side (no FLUXGhost / machine needed),
// so this spec is CI-safe and must NOT self-skip. It asserts screen CONTENT only:
// titles, connection-type options, instruction imagery (src/alt exists, not pixels),
// and back/exit navigation. It never proceeds into steps that need a real device.
//
// From the editor, setup opens as a dialog over the drawing: the page (hash) stays the editor's.

const EDITOR_URL = '#/studio/beambox';
const DIALOG = '[data-editor-machine-setup]';

const openMachineSetup = () => {
  cy.getMenuItem(['Machines'], 'Add Machine…').click();
  cy.get(DIALOG, { timeout: 15000 }).should('exist');
  cy.location('hash').should('include', EDITOR_URL);
  // Model-selection step landed with its heading.
  cy.contains(`${DIALOG} h1`, 'Select Your Machine Type').should('be.visible');
};

const expectConnectionTypes = () => {
  cy.contains(`${DIALOG} h1`, 'How do you wish to connect?', { timeout: 15000 }).should('be.visible');
  cy.location('hash').should('include', EDITOR_URL);
};

describe('machine setup screens (BB2 / Ador)', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  it('opens the machine-model selection screen with BB2 and Ador present', () => {
    openMachineSetup();

    // Every model is on one level: no series to drill into.
    cy.get(DIALOG).contains('Ador').should('be.visible');
    cy.get(DIALOG).contains('Beambox II').should('be.visible');
    cy.get(DIALOG).contains('Beambox (Pro)').should('be.visible');
    cy.get(DIALOG).contains('HEXA').should('be.visible');
  });

  it('BB2: walks the setup screens and verifies model-specific content', () => {
    openMachineSetup();

    // Beambox II -> connection type (model=fbb2).
    cy.get(DIALOG).contains('Beambox II').click();

    // Connection-type screen: title + the options offered for BB2.
    expectConnectionTypes();
    cy.get('#connect-wifi').should('be.visible').and('contain.text', 'Wi-Fi');
    cy.get('#connect-wired').should('be.visible').and('contain.text', 'Wired Network');
    cy.get('#connect-ether2ether').should('be.visible').and('contain.text', 'Direct Connection');
    // fbb2 is a USB-capable model, so the USB option must be present.
    cy.get('#connect-usb').should('be.visible').and('contain.text', 'USB Connection');

    // Enter the Wi-Fi screen: assert instruction imagery is the BB2 (nxModel) panel image.
    cy.get('#connect-wifi').click();
    cy.contains(`${DIALOG} h1`, 'Connecting to Wi-Fi', { timeout: 15000 }).should('be.visible');
    cy.get(`${DIALOG} img[src*="beambox-2-panel"]`).should('exist').and('have.attr', 'src');

    // Back navigation returns to the connection-type screen without residue.
    cy.get(DIALOG).contains('button', 'Back').click();
    expectConnectionTypes();
    cy.get('#connect-wifi').should('be.visible');
  });

  it('Ador: walks the setup screens and verifies content differs from BB2', () => {
    openMachineSetup();

    // Ador is a direct model: clicking it jumps straight to the connection-type screen.
    cy.get(DIALOG).contains('Ador').click();

    // Connection-type screen for Ador.
    expectConnectionTypes();
    cy.get('#connect-wifi').should('be.visible').and('contain.text', 'Wi-Fi');
    cy.get('#connect-wired').should('be.visible').and('contain.text', 'Wired Network');
    cy.get('#connect-ether2ether').should('be.visible').and('contain.text', 'Direct Connection');
    // ado1 is a USB-capable model too.
    cy.get('#connect-usb').should('be.visible').and('contain.text', 'USB Connection');

    // Enter the Wi-Fi screen: Ador uses a DIFFERENT panel image than BB2.
    cy.get('#connect-wifi').click();
    cy.contains(`${DIALOG} h1`, 'Connecting to Wi-Fi', { timeout: 15000 }).should('be.visible');
    cy.get(`${DIALOG} img[src*="ador-network"]`).should('exist').and('have.attr', 'src');
    // Guard the model-specific difference: BB2's image must NOT be on the Ador screen.
    cy.get(`${DIALOG} img[src*="beambox-2-panel"]`).should('not.exist');

    // Back navigation returns to the connection-type screen.
    cy.get(DIALOG).contains('button', 'Back').click();
    expectConnectionTypes();
    cy.get('#connect-wifi').should('be.visible');
  });

  it('returns to the editor from the wizard without residue', () => {
    openMachineSetup();

    // From the model-selection step, Cancel closes the dialog: the editor was never left.
    cy.get(DIALOG).contains('button', /^Cancel$/).click();
    cy.get(DIALOG).should('not.exist');

    // Canvas is still there and functional.
    cy.location('hash').should('include', EDITOR_URL);
    cy.get('#svgcontent').should('exist');
    cy.window().its('svgCanvas').should('exist');
  });
});
