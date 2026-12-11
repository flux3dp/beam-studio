import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import Markdown from './markdown';

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: unknown[]) => mockOpen(...args) }));

const renderMarkdown = (text: string) => render(<Markdown text={text} />).container;

describe('Markdown', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders headings at chat size, paragraphs and hard line breaks', () => {
    const container = renderMarkdown('# Title\n## Section\n### Detail\n\nLine one\nline two\n\nNext paragraph');

    expect(container.querySelector('h3')).toHaveTextContent('Title');
    expect(container.querySelector('h4')).toHaveTextContent('Section');
    expect(container.querySelector('h5')).toHaveTextContent('Detail');
    expect(container.querySelectorAll('p')).toHaveLength(2);
    expect(container.querySelector('p')?.querySelector('br')).not.toBeNull();
  });

  it('renders emphasis, strikethrough, inline code and escapes', () => {
    const container = renderMarkdown('**bold** *italic* ~~old~~ `a*b*c` \\*literal\\*');
    const paragraph = container.querySelector('p')!;

    expect(paragraph.querySelector('strong')).toHaveTextContent('bold');
    expect(paragraph.querySelector('em')).toHaveTextContent('italic');
    expect(paragraph.querySelector('del')).toHaveTextContent('old');
    expect(paragraph.querySelector('code')).toHaveTextContent('a*b*c');
    expect(paragraph).toHaveTextContent('*literal*');
  });

  it('renders ordered lists with a start, nested lists and tight items', () => {
    const container = renderMarkdown('3. First\n   - child a\n   - child b\n4. Second\n\n- Loose\n\n- Items');
    const ordered = container.querySelector('ol')!;

    expect(ordered).toHaveAttribute('start', '3');
    expect(ordered.children).toHaveLength(2);
    expect(ordered.querySelector('ul')?.children).toHaveLength(2);
    // A one-line item holds its text without a paragraph
    expect(ordered.querySelector('li > p')).toBeNull();

    const loose = container.querySelectorAll(':scope > div > ul > li');

    expect(loose).toHaveLength(2);
    expect(loose[0].querySelector('p')).toHaveTextContent('Loose');
  });

  it('renders tables with column alignment', () => {
    const container = renderMarkdown('| Material | Speed |\n|:--|--:|\n| Wood | 8 mm/s |\n| Acrylic |');

    expect(container.querySelectorAll('th')).toHaveLength(2);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(container.querySelectorAll('td')[1]).toHaveStyle({ textAlign: 'right' });
    // A short row still fills every column
    expect(container.querySelectorAll('tbody tr')[1].children).toHaveLength(2);
  });

  it('renders blockquotes, rules and code fences, including one still streaming', () => {
    const container = renderMarkdown('> Note\n\n---\n\n```\nG28\nG1 X0\n```\n\n```js\nconst a');

    expect(container.querySelector('blockquote')).toHaveTextContent('Note');
    expect(container.querySelector('hr')).not.toBeNull();
    expect(container.querySelectorAll('pre')).toHaveLength(2);
    expect(container.querySelectorAll('pre')[0]).toHaveTextContent('G28 G1 X0');
    expect(container.querySelectorAll('pre')[1]).toHaveTextContent('const a');
  });

  it('opens web links in the system browser and never renders unsafe ones as links', () => {
    const container = renderMarkdown(
      '[Help](https://support.flux3dp.com/a) [bad](javascript:alert(1)) see https://flux3dp.com/x.',
    );
    const links = container.querySelectorAll('a');

    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', 'https://support.flux3dp.com/a');
    expect(links[1]).toHaveAttribute('href', 'https://flux3dp.com/x');
    expect(container).toHaveTextContent('bad');

    const click = fireEvent.click(links[0]);

    expect(click).toBe(false); // default navigation prevented
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/a');
  });

  it('shows https images and only the alt text of others', () => {
    const container = renderMarkdown('![diagram](https://example.com/a.png) ![local](/files/b.png)');

    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('img')).toHaveAttribute('alt', 'diagram');
    expect(container).toHaveTextContent('local');
  });

  it('never turns answer text into markup', () => {
    const container = renderMarkdown('<img src=x onerror="alert(1)"> <b>hi</b>');

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect(container).toHaveTextContent('<b>hi</b>');
  });
});
