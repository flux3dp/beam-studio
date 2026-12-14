import { selectOptionWithKeyboard } from '../../support/utils';

const i18n: Record<string, { language: string; title: string }> = {
  Català: { language: 'Idioma', title: 'Sense títol' },
  English: { language: 'Language', title: 'Untitled' },
  Italiano: { language: 'Lingua', title: 'Senza titolo' },
  Norsk: { language: 'Språk', title: 'Uten tittel' },
  'Tiếng Việt': { language: 'Ngôn ngữ', title: 'Chưa đặt tên' },
  繁體中文: { language: '語言', title: '未命名' },
};

function checkLang(lang: string) {
  const { language, title } = i18n[lang];

  cy.get('#select-lang').closest('.ant-select').as('select');
  cy.get('@select').find('.ant-select-selection-item').click();
  cy.get('@select').should('have.class', 'ant-select-open');

  selectOptionWithKeyboard('@select', lang);

  cy.get('#select-lang-label').findByText(language, { timeout: 10000 }).should('be.visible');
  cy.get('[data-title-text]', { timeout: 10000 }).should('have.text', title);
}

describe('preference language', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.go2Preference();
  });

  Object.keys(i18n).forEach((lang) => {
    it(`choose ${lang}`, () => {
      checkLang(lang);
    });
  });
});
