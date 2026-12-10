import { buf as crc32Buf } from 'crc-32';
import { md5 } from '../../support/utils';

const isRunningAtGithub = Cypress.env('envType') === 'github';
const isWindows = Cypress.platform === 'win32';

const uploadFile = (fileName, selector = 'input#file-input') => {
  cy.fixture(fileName, 'base64')
    .then(Cypress.Blob.base64StringToBlob)
    .then((blob) => {
      const file = new File([blob], fileName, { type: 'image/png' });
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      cy.get(selector).then(($input) => {
        ($input[0] as any).files = dataTransfer.files;
        cy.wrap($input).trigger('change', { force: true });
      });
    });
};

const checkCrc32 = (filePath, expectedValues) => {
  cy.readFile(filePath, null).then((buf) => {
    const expectedValue = isRunningAtGithub
      ? isWindows
        ? (expectedValues.githubWindows ?? expectedValues.default)
        : (expectedValues.githubLinux ?? expectedValues.default)
      : expectedValues.default;
    expect(crc32Buf(buf)).to.equal(expectedValue);
  });
};

const exportFile = (type: string) => {
  cy.getMenuItem(['File', 'Export'], type).click();
};

const checkMd5 = (path, expectedValues) => {
  cy.readFile(path).then((info) => {
    const expectedValue = (() => {
      if (isRunningAtGithub) {
        if (isWindows) return expectedValues.githubWindows ?? expectedValues.default;
        else return expectedValues.githubLinux ?? expectedValues.default;
      } else {
        return expectedValues.default;
      }
    })();

    expect(md5(info)).to.equal(expectedValue);
  });
};

describe('manipulate file', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  it('open file', () => {
    cy.getMenuItem(['File'], 'Open').click();
    uploadFile('flux.png');
    cy.get('#svg_1').should('exist');
    cy.showPanel('objects');
    cy.get('#w_size').should('have.value', '300');
    cy.get('#h_size').should('have.value', '210');
  });

  it('save file', () => {
    cy.getMenuItem(['File'], 'Save').click();
    checkCrc32(Cypress.env('cypressDownloadBeamPath'), { default: 687563755 });
  });

  it('save as file', () => {
    // Delete the file from previous "save file" test to ensure we check the correct file
    const downloadPath = Cypress.env('cypressDownloadBeamPath');

    cy.task('deleteFile', downloadPath, { log: false }).then(() => {
      cy.clickToolBtn('Rectangle');
      cy.get('svg#svgcontent')
        .trigger('mousedown', 100, 100, { force: true })
        .trigger('mousemove', 400, 400, { force: true })
        .trigger('mouseup', { force: true });

      cy.get('#svg_1').should('exist').should('not.have.attr', 'opacity');
      cy.showPanel('objects');
      cy.get('#x_position').clear().type('100{enter}');
      cy.get('#y_position').clear().type('100{enter}');
      cy.get('#w_size').clear().type('100{enter}');
      cy.get('#h_size').clear().type('100{enter}');

      cy.getMenuItem(['File'], 'Save As...').click();
      // "Save As" also saves to untitled.beam (same as "Save"), so use the same path
      checkCrc32(downloadPath, { default: 1190607309 });
    });
  });

  it('export bvg file', () => {
    exportFile('BVG');
    checkMd5(Cypress.env('cypressDownloadBvgPath'), { default: '75e498253e28f532caa9d23a967076b2' });
  });

  // The canvas is empty here: SVG, PNG and JPG export ask for content instead of writing a blank file
  ['SVG', 'PNG', 'JPG'].forEach((type) => {
    it(`asks for content before exporting an empty canvas as ${type}`, () => {
      exportFile(type);
      cy.contains('Please add objects first').should('exist');
    });
  });

  it('upload file by drag and drop', () => {
    uploadFile('flux.png', '#workarea');
  });
});
