const command = '[data-testid="export-selected-svg"]';
const preview = '[data-testid="selected-svg-preview"]';

const openPreview = () => {
  cy.get('#piece').rightclick({ scrollBehavior: false });
  cy.get(command).should('be.visible').click();
  cy.get(preview).should('be.visible');
};

describe('export selected vectors as SVG', () => {
  let downloads: Blob[];

  beforeEach(() => {
    downloads = [];
    cy.landingEditor();
    cy.get('#svgcontent > g.layer')
      .first()
      .then((layers) => {
        layers[0].insertAdjacentHTML(
          'beforeend',
          '<rect id="neighbour" data-object-name="private" x="700" y="600" width="600" height="800" rx="67" fill="#234053"/>' +
            '<rect id="piece" x="1420" y="650" width="700" height="700" rx="350" fill="#227765"/>',
        );
      });
    cy.window().then((win) => {
      const create = win.URL.createObjectURL.bind(win.URL);
      cy.stub(win.URL, 'createObjectURL').callsFake((data: Blob) => {
        if (data.type === 'image/svg+xml') downloads.push(data);
        return create(data);
      });
    });
    cy.get('#piece').click({ scrollBehavior: false });
  });

  it('downloads exactly the preview, leaves the source intact and keeps File → Export page-wide', () => {
    let expected = '';

    openPreview();
    cy.get(preview)
      .should('contain', '70 × 70 mm')
      .find('img')
      .then((images) => {
        const img = images[0];
        expected = decodeURIComponent(img.src.slice(img.src.indexOf(',') + 1));
        expect(downloads).to.have.length(0);
      });
    cy.contains('.ant-modal button', 'Download SVG').should('be.enabled').click();
    cy.wrap(downloads)
      .should('have.length', 1)
      .then(() => downloads[0].text())
      .then((file) => {
        expect(file).to.eq(expected);
        expect(file).not.to.match(/neighbour|private|data-|<filter|<title|<defs|id=/);
        const svg = new DOMParser().parseFromString(file, 'image/svg+xml').documentElement;
        expect(svg.getAttribute('viewBox')).to.eq('0 0 700 700');
        expect(svg.getAttribute('width')).to.eq('70mm');
        expect(svg.getAttribute('height')).to.eq('70mm');
        expect(svg.children).to.have.length(1);
        expect(svg.querySelector('rect')?.getAttribute('rx')).to.eq('350');
        expect(svg.querySelector('rect')?.getAttribute('transform')).to.eq('matrix(1 0 0 1 -1420 -650)');
      });
    cy.get('#piece').should('have.attr', 'x', '1420');
    cy.get('#neighbour').should('exist');
    cy.getMenuItem(['File', 'Export'], 'SVG').click();
    cy.wrap(downloads)
      .should('have.length', 2)
      .then(() => downloads[1].text())
      .then((file) => {
        const svg = new DOMParser().parseFromString(file, 'image/svg+xml');
        expect(svg.querySelector('#piece')?.getAttribute('width')).to.eq('700');
        expect(svg.querySelector('#neighbour')?.getAttribute('width')).to.eq('600');
        expect(svg.documentElement.getAttribute('viewBox')).not.to.eq('0 0 700 700');
      });
  });

  it('keeps both selected vectors through cancel and exports them in their layer order', () => {
    cy.window().then((win) => (win as unknown as { svgCanvas: { selectAll: () => void } }).svgCanvas.selectAll());
    openPreview();
    cy.get(preview).should('contain', '142 × 80 mm');
    cy.contains('.ant-modal button', 'Cancel').click();
    cy.get('[data-tempgroup] > rect').should('have.length', 2);
    openPreview();
    cy.contains('.ant-modal button', 'Download SVG').should('be.enabled').click();
    cy.wrap(downloads)
      .should('have.length', 1)
      .then(() => downloads[0].text())
      .then((file) => {
        const svg = new DOMParser().parseFromString(file, 'image/svg+xml');
        expect(svg.documentElement.getAttribute('viewBox')).to.eq('0 0 1420 800');
        expect(svg.querySelectorAll('[stroke]').length).to.eq(0);
        expect(Array.from(svg.querySelectorAll('rect'), (el) => el.getAttribute('rx'))).to.deep.equal(['67', '350']);
      });
  });

  it('does not download a stale or newly restricted selection', () => {
    openPreview();
    cy.get(preview).find('img').should('be.visible');
    cy.get('#piece').invoke('attr', 'data-np', '1');
    cy.get(preview).should('contain', 'changed').find('img').should('not.exist');
    cy.contains('.ant-modal button', 'Download SVG').should('be.disabled');
    cy.contains('.ant-modal button', 'Cancel').click();
    openPreview();
    cy.get(preview).should('contain', 'licensed artwork').find('img').should('not.exist');
    cy.contains('.ant-modal button', 'Download SVG').should('be.disabled');
    cy.wrap(downloads).should('have.length', 0);
  });
});
