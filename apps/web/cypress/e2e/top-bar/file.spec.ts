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

const reopenDownload = (path: string) => {
  cy.readFile(path, null).should((bytes) => {
    expect(bytes.subarray(0, 4).toString()).to.equal('Beam');
  });
  cy.landingEditor();
  cy.get('input[data-file-input="import_image"]').first().selectFile(path, { force: true });
  cy.get('#svgcontent g.layer').should('exist');
};

const exportFile = (type: string) => {
  cy.getMenuItem(['File', 'Export'], type).click();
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
    cy.inputValueCloseTo('#w_size', 300, 0.01);
    cy.inputValueCloseTo('#h_size', 210, 0.01);
  });

  it('save file', () => {
    const downloadPath = Cypress.env('cypressDownloadBeamPath');
    cy.task('deleteFile', downloadPath, { log: false });
    cy.getMenuItem(['File'], 'Save').click();
    cy.contains('.ant-modal button', 'Download').click();
    reopenDownload(downloadPath);
    cy.get('#svgcontent g.layer > title').should('have.text', 'Layer 1');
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
      cy.contains('.ant-modal button', 'Download').click();
      // "Save As" also saves to untitled.beam (same as "Save"), so use the same path
      reopenDownload(downloadPath);
      cy.get('#svgcontent g.layer rect').should('have.length', 1).click({ force: true });
      cy.showPanel('objects');
      for (const field of ['x_position', 'y_position', 'w_size', 'h_size']) {
        cy.inputValueCloseTo(`#${field}`, 100, 0.01);
      }
    });
  });

  it('export bvg file', () => {
    const downloadPath = Cypress.env('cypressDownloadBvgPath');
    cy.task('deleteFile', downloadPath, { log: false });
    exportFile('BVG');
    cy.readFile(downloadPath).should((content) => {
      const svg = new DOMParser().parseFromString(content, 'image/svg+xml');
      expect(svg.querySelector('parsererror')).to.be.null;
      expect(svg.documentElement.getAttribute('viewBox')).to.equal('0 0 4000 3750');
      expect(svg.querySelector('g.layer > title')?.textContent).to.equal('Layer 1');
    });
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
