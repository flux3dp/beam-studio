// ***********************************************
// This example commands.js shows you how to
// create various custom commands and overwrite
// existing commands.
//
// For more comprehensive examples of custom
// commands please read more here:
// https://on.cypress.io/custom-commands
// ***********************************************
//
//
// -- This is a parent command --

const setStorage = () => {
  window.localStorage.setItem('active-lang', '"en"');
  window.localStorage.setItem('printer-is-ready', 'true');
  window.localStorage.setItem('keep-flux-id-login', 'true');
  window.localStorage.setItem('enable-sentry', 'false');
  window.localStorage.setItem(
    'alert-config',
    JSON.stringify({ 'skip-interface-tutorial': true, 'done-first-cali': true }),
  );
  window.localStorage.setItem('last-installed-version', 'web');
  window.localStorage.setItem('did-gesture-tutorial', '1');
  // FLUX 101 nudge already answered, or it covers the editor on every landing
  window.localStorage.setItem(
    'flux-101',
    JSON.stringify({
      anonymous: { lessons: {}, nudgeDismissed: true, updatedAt: '1970-01-01T00:00:00.000Z' },
    }),
  );
  window.localStorage.setItem('beambox-preference', '{"font-convert":"2.0", "auto-switch-tab": false, "svg-preprocessing":false}');
  window.localStorage.setItem('announcement-record', '{"times":1,"isIgnored":[], "skip":true}');
};

// Progress indicator selectors used across the app
const PROGRESS_SELECTORS = {
  progress: '.progress',
  alertProgress: 'div[class*="AlertAndProgress-module__nonstop--"]',
  modalBody: 'div.ant-modal-body',
};

/**
 * Landing editor command with session caching support.
 *
 * Uses cy.session() to cache localStorage setup across tests,
 * reducing setup time significantly. The session caches the storage state,
 * while each test still visits the page to get a fresh DOM and svgCanvas.
 *
 * @param opts - Cypress visit options (onBeforeLoad, etc.)
 *               Note: When custom opts are provided, session caching is skipped
 *               to ensure the custom hooks are applied correctly.
 */
Cypress.Commands.add('landingEditor', (opts: Partial<Cypress.VisitOptions> = {}) => {
  const hasCustomOptions = Object.keys(opts).length > 0;

  if (hasCustomOptions) {
    // Skip session caching when custom options are provided (e.g., onBeforeLoad)
    // These need to run fresh each time
    setStorage();
    cy.visit('/#/studio/beambox', { ...opts, failOnStatusCode: false });
  } else {
    // Use session caching for standard editor landing
    cy.session(
      'editor-storage',
      () => {
        // Session setup: configure localStorage
        setStorage();
        // Visit once to ensure the session is properly initialized
        cy.visit('/#/studio/beambox', { failOnStatusCode: false });
        cy.get('#topbar-go', { timeout: 30000 }).should('be.visible');
      },
      {
        cacheAcrossSpecs: false, // Disable cross-spec caching to prevent parallel test interference
        validate() {
          // Validate that our storage items still exist
          cy.window().then((win) => {
            expect(win.localStorage.getItem('printer-is-ready')).to.eq('true');
          });
        },
      },
    );

    // After session restore, visit the editor to get fresh DOM/svgCanvas
    cy.visit('/#/studio/beambox', { failOnStatusCode: false });
  }

  cy.on('window:load', (win) => {
    win.onbeforeunload = null;
  });
  // Wait for the root element to be rendered first (React hydration)
  cy.get('#root').should('exist');
  // Then wait for the editor container to be visible (indicates app has mounted)
  cy.get('.studio-container', { timeout: 30000 }).should('be.visible');
  // Finally wait for GoButton to detect frontend render complete
  cy.get('#topbar-go', { timeout: 30000 }).should('exist');
  // Wait for svgCanvas to be available on window object
  cy.window().its('svgCanvas', { timeout: 5000 }).should('exist');
});

/**
 * Wait for progress/loading indicators to disappear
 * More reliable than arbitrary cy.wait() calls
 */
Cypress.Commands.add('waitForProgress', (timeout = 10000) => {
  cy.get(PROGRESS_SELECTORS.progress, { timeout }).should('not.exist');
});

/**
 * Wait for heavy operations like image processing to complete
 * Checks both progress indicators and modal states
 */
Cypress.Commands.add('waitForImageProcessing', (timeout = 15000) => {
  // Wait for any progress indicators to disappear
  cy.get('body').then(($body) => {
    if ($body.find(PROGRESS_SELECTORS.progress).length > 0) {
      cy.get(PROGRESS_SELECTORS.progress, { timeout }).should('not.exist');
    }
    if ($body.find(PROGRESS_SELECTORS.alertProgress).length > 0) {
      cy.get(PROGRESS_SELECTORS.alertProgress, { timeout }).should('not.exist');
    }
  });
});

Cypress.Commands.add('loginAndLandingEditor', (opts: Partial<Cypress.VisitOptions> = {}) => {
  setStorage();

  window.localStorage.setItem('printer-is-ready', 'false');
  cy.visit('/#/initialize/connect/flux-id-login', opts);
  cy.on('window:load', (win) => {
    win.onbeforeunload = null;
  });
  const username = Cypress.env('username');
  const password = Cypress.env('password');

  cy.get('input#email-input').type(username);
  cy.get('input#password-input').type(password);
  cy.get('button[class^="ant-btn"]').contains('Sign In').click({ force: true });
  cy.get('.ant-modal-content').should('exist').and('have.text', 'Successfully logged in.OK');
  cy.contains('button span', 'OK').click();
  // Wait for svgCanvas to be available instead of arbitrary wait
  cy.window().its('svgCanvas', { timeout: 5000 }).should('exist');
});

Cypress.Commands.add('uploadFile', (fileName: string, fileType = '') => {
  cy.get('input[data-file-input="import_image"').then(($input) => {
    cy.fixture(fileName, 'base64')
      .then(Cypress.Blob.base64StringToBlob)
      .then((blob) => {
        const el = $input[0] as HTMLInputElement;
        const testFile = new File([blob], fileName, { type: fileType });
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(testFile);
        el.files = dataTransfer.files;
        return cy.wrap($input).first().trigger('change', { force: true });
      });
  });
});

/**
 * Upload a bitmap image (PNG, JPG) and wait for it to be fully processed
 * This is a convenience wrapper around uploadFile that automatically waits
 * for the image element to have valid base64 data in xlink:href
 *
 * @param fileName - The fixture file name (e.g., 'flux.png')
 * @param options - Optional configuration
 * @param options.selector - Element selector to wait for (default: '#svg_1')
 * @param options.timeout - Max wait time in ms (default: 15000)
 */
Cypress.Commands.add('uploadImage', (fileName: string, options?: { selector?: string; timeout?: number }) => {
  const { selector = '#svg_1', timeout = 15000 } = options || {};

  // Determine file type from extension
  const ext = fileName.split('.').pop()?.toLowerCase();
  const fileTypeMap: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
  };
  const fileType = fileTypeMap[ext || ''] || 'image/png';

  // Upload the file
  cy.uploadFile(fileName, fileType);

  // Wait for the image to be processed (element exists with valid base64 data)
  cy.get(selector, { timeout })
    .should('exist')
    .should('have.attr', 'xlink:href')
    .and('match', /^data:image\//);
});

Cypress.Commands.add('dragTo', { prevSubject: 'element' }, (subject, targetEl) => {
  cy.wrap(subject).trigger('dragstart', { force: true });
  cy.get(targetEl).trigger('dragenter', { force: true });
  cy.get(targetEl).trigger('dragend', { force: true });
});

Cypress.Commands.add('disableImageDownSampling', () => {
  const bbPref = JSON.parse(window.localStorage.getItem('beambox-preference'));
  bbPref.image_downsampling = false;
  window.localStorage.setItem('beambox-preference', JSON.stringify(bbPref));
});

Cypress.Commands.add('setUpBackend', (ip: string) => {
  window.localStorage.setItem('host', ip);
});

/**
 * Select a machine in the device selector and wait until the top bar shows its name.
 *
 * The workarea-resize confirm ("Yes") only renders when the machine's model differs from the
 * current document workarea AND the device is newly selected (get-device.ts) — so it is clicked
 * WHEN PRESENT instead of being awaited unconditionally, which used to hang for 150s on a
 * matched-model machine or a same-device reconnect.
 *
 * `options.onSelect` fires immediately before the device row is clicked — i.e. right before
 * DeviceMaster.select() starts — so timing specs can measure the full connection window.
 */
Cypress.Commands.add('connectMachine', (machineName: string, options: { onSelect?: () => void } = {}) => {
  cy.findByTestId('select-machine').should('exist');
  cy.findByTestId('select-machine').click();
  // with a discovered machine already selected the button opens the machine menu: go on to the picker from there
  cy.get('body').then(($body) => {
    const selectItem = $body
      .find('.ant-dropdown:not(.ant-dropdown-hidden) .ant-dropdown-menu-item')
      .filter((_, el) => (el.textContent || '').includes('Select a machine'));

    if (selectItem.length) cy.wrap(selectItem.first()).click();
  });
  cy.findByText(machineName).should('exist');
  cy.then(() => options.onSelect?.());
  cy.findByText(machineName).click();

  // The top-bar name is NOT a sufficient connected signal: TopBarController.setSelectedDevice
  // runs at selection time, BEFORE DeviceMaster.select() (get-device.ts) — the name shows
  // immediately while the "Connecting…" progress modal and (conditionally) the workarea confirm
  // are still to come. Connected = name shown AND no modal remains, stable across two polls
  // (which rides out the brief gap between the selector closing and the progress modal opening).
  const deadline = Date.now() + 150000;
  let stablePolls = 0;
  const waitConnected = (): void => {
    cy.get('body').then(($body) => {
      const yes = $body
        .find('.ant-modal-footer .ant-btn-primary')
        .filter((_, el) => (el.textContent || '').includes('Yes'));

      if (yes.length) {
        stablePolls = 0;
        cy.wrap(yes.first()).click({ force: true });
      } else {
        const nameShown = $body.find('[data-testid="select-machine"]').text().includes(machineName);
        const noModalLeft = $body.find('.ant-modal-content').length === 0;

        stablePolls = nameShown && noModalLeft ? stablePolls + 1 : 0;

        if (stablePolls >= 2) return;
      }

      if (Date.now() > deadline) {
        throw new Error(`connectMachine: "${machineName}" not connected within 150s`);
      }

      cy.wait(500).then(waitConnected);
    });
  };

  waitConnected();
  cy.findByTestId('select-machine').contains(machineName).should('exist');
});

/**
 * Navigate to a specific settings category in the settings modal sidebar
 */
Cypress.Commands.add('goToSettingsCategory', (category: string) => {
  // Find sidebar item by text and click it
  cy.get('[class*="SettingsModal-module__sidebar-item"]').contains(category).click();
});

/**
 * Apply settings in the new settings modal
 */
Cypress.Commands.add('applySettings', () => {
  cy.get('.ant-modal-footer button.ant-btn-primary').contains('Apply').click();
});

/**
 * Open the top bar menu, walk the given submenu path, and yield the target item.
 *
 * Navigation is idempotent and self-healing: the root menu is only opened while closed,
 * and a submenu is only clicked while not already open, so re-walking never toggles
 * anything shut. Each step yields a tick (so szhsin can render) before the next is
 * checked; a missing element is waited out and re-checked, and a menu that closed
 * unexpectedly mid-walk is reopened and re-walked from the top — all bounded by
 * `timeout`, retrying every `interval` until the target appears.
 */
Cypress.Commands.add(
  'getMenuItem',
  (path: string[], target: string, options: { interval?: number; timeout?: number } = {}) => {
    const { interval = 200, timeout = 15000 } = options;
    const $ = Cypress.$;
    const BUTTON = 'div[data-testid="top-bar-menu"] [class*="menu-btn-container"]';
    const OPEN_CLASS = 'szh-menu__item--open';
    const deadline = Date.now() + timeout;

    const $root = () => $('ul[aria-label="Menu"]:visible').first();
    const $item = (selector: string, text: string) =>
      // Portalled submenus are siblings of the root list inside the menu container.
      $root()
        .parent()
        .find('ul[role="menu"]:visible')
        .find(selector)
        .filter((_, el) => $(el).text().includes(text))
        .filter(':visible')
        .first();

    // Native click without Cypress actionability checks, so a vanished element is a
    // harmless no-op rather than a thrown failure. Must target the element that owns
    // the onClick (e.g. the szhsin button itself), since events only bubble upward.
    const click = ($el: JQuery<HTMLElement>) => {
      const el = $el[0];

      if (!el?.isConnected) return;

      ['mousedown', 'mouseup', 'click'].forEach((type) => {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
      });
    };

    const wait = (next: () => Cypress.Chainable<JQuery<HTMLElement>>) => cy.wait(interval, { log: false }).then(next);

    const nav = (i: number): Cypress.Chainable<JQuery<HTMLElement>> =>
      cy.then(() => {
        if (Date.now() > deadline) {
          throw new Error(`getMenuItem(["${path.join('", "')}"], "${target}") timed out after ${timeout}ms`);
        }

        // 1. (Re)open the root menu if it is closed, then restart the walk from the top.
        if ($root().length === 0) {
          click($(BUTTON));

          return wait(() => nav(0));
        }

        // 2. Whole path is open -> locate the target.
        if (i === path.length) {
          const $target = $item('.szh-menu__item', target);

          return $target.length ? cy.wrap($target) : wait(() => nav(i));
        }

        // 3. Open submenu i if it is not already open, then advance after a render tick.
        const $sub = $item('.szh-menu__item--submenu', path[i]);

        if ($sub.length === 0) return wait(() => nav(i));

        if (!$sub.hasClass(OPEN_CLASS)) click($sub);

        return cy.then(() => nav(i + 1));
      });

    return nav(0);
  },
);

Cypress.Commands.add('go2Preference', () => {
  cy.getMenuItem(['File'], 'Preferences').click();
  cy.get('.ant-modal-content', { timeout: 10000 }).should('be.visible');
});

Cypress.Commands.add('checkToolBtnActive', (id: string, active = true) => {
  cy.get(`#left-${id}`).should('exist');
  cy.get(`#left-${id}[class*='LeftPanelButton-module__active']`).should(active ? 'exist' : 'not.exist');
});

Cypress.Commands.add('clickToolBtn', (id: string, checkActive = true) => {
  cy.get(`#left-${id}`).should('exist');
  cy.get(`#left-${id}`).click({ timeout: 15000, force: true });
  if (checkActive) cy.checkToolBtnActive(id);
});

Cypress.Commands.add('clickToolGroupBtn', (groupId: string, optionId: string, checkActive = true) => {
  cy.get(`#left-${groupId}`).should('exist');
  // The options popover opens on right-click (or a long press) on the group button
  cy.get(`#left-${groupId}`).rightclick({ force: true });
  cy.get(`#tool-option-${optionId}`, { timeout: 5000 }).should('be.visible').click();

  if (checkActive) cy.checkToolBtnActive(groupId);
});

Cypress.Commands.add('changeWorkarea', (workarea: string, save = true) => {
  cy.get('button[aria-label="Document Settings"]:visible').first().click();
  cy.get('#workareaSelect').closest('.ant-select').as('select');
  cy.get('@select').find('.ant-select-selection-item').click();
  cy.get('@select').should('have.class', 'ant-select-open');
  cy.get('.ant-select-item-option-content').contains(workarea).click({ force: true });
  if (save) cy.get('button.ant-btn').contains('Save').click({ force: true });
});

Cypress.Commands.add('selectPreset', (presetName: string) => {
  cy.findByRole('button', { name: 'Choose material' }).click();
  const [material, variant] = presetName.split(' - ');

  if (variant) {
    cy.findByRole('radiogroup', { name: material })
      .contains('label', new RegExp('^' + Cypress._.escapeRegExp(variant) + '$'))
      .find('input')
      .should('be.enabled')
      .parent()
      .click();
  } else {
    cy.contains('label[data-entry-id]', presetName).click();
  }
  cy.findByRole('button', { name: 'Apply to layer' }).click();
  cy.get('label[data-entry-id]').should('not.exist');
});

Cypress.Commands.add('inputValueCloseTo', (selector: string, value: number, tolerance: number) => {
  cy.get(selector)
    .invoke('val')
    .then((val) => {
      expect(parseFloat(val as string)).to.be.closeTo(value, tolerance);
    });
});

Cypress.Commands.add('inputText', (value: string) => {
  cy.realType(value);
});

Cypress.Commands.add('getElementTitle', (childSelector = '') => {
  const elementTitleModulePrefix = 'ElementTitle-module__';
  const selectors = [`[class*="${elementTitleModulePrefix}element-title"]`];

  if (childSelector) selectors.push(childSelector);

  return cy.get(selectors.join(' '));
});

Cypress.Commands.add('openPathPreview', (timeout = 40000) => {
  cy.get('#topbar-path-preview').click();
  cy.get('#preview-paths', { timeout }).should('not.have.attr', 'aria-disabled', 'true').click();
  cy.get('#path-preview-panel', { timeout }).should('exist');
  cy.get('#progress-bar input.slider', { timeout }).should('exist');
  cy.get('#path-preview-side-panel', { timeout }).should('not.contain', 'NaN');
});

Cypress.Commands.add('getTopBar', (childSelector = '') => {
  const topBarModulePrefix = 'TopBar-module__';
  const selectors = [`[class*="${topBarModulePrefix}top-bar"]`];

  if (childSelector) selectors.push(childSelector);

  return cy.get(selectors.join(' '));
});

Cypress.Commands.add('moveElementToLayer', (targetLayer: string) => {
  // Wait for select to be rendered (depends on selectedElementStore update)
  cy.findByTestId('move-layer-select', { timeout: 10000 }).should('exist').find('.ant-select-selector').click();
  cy.get('.ant-select-item').contains(targetLayer).click();
});

Cypress.Commands.add('showPanel', (panelName: 'layers' | 'objects') => {
  const componentName = panelName === 'layers' ? 'rightPanelLayer' : 'rightPanelObject';
  cy.get(`#${componentName}-tab`).click();
});

//
//
// -- This is a child command --
// Cypress.Commands.add('drag', { prevSubject: 'element'}, (subject, options) => { ... })
//
//
// -- This is a dual command --
// Cypress.Commands.add('dismiss', { prevSubject: 'optional'}, (subject, options) => { ... })
//
//
// -- This will overwrite an existing command --
// Cypress.Commands.overwrite('visit', (originalFn, url, options) => { ... })
