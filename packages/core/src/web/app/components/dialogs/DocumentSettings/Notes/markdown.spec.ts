import { readEditor, renderMarkdown, safeLink } from './markdown';

const images = { photo: 'data:image/png;base64,iVBORw0KGgo=' };
const render = (markdown: string) => {
  const root = document.createElement('div');

  root.append(renderMarkdown({ images, markdown }));

  return root;
};

describe('file notes Markdown', () => {
  const markdown = [
    '## Material notes',
    '**Bold _and italic_** with [a **link**](https://example.com/cut\\(1\\)).\nNext line.',
    '- Birch\n- Acrylic',
    '1. Prepare\n2. Finish',
    '![Reference \\[A\\]](notes:photo)',
  ].join('\n\n');

  it('recreates the editable structure and serializes the same Markdown and referenced images', () => {
    const root = render(markdown);

    expect(root.querySelector('h2')?.textContent).toBe('Material notes');
    expect(root.querySelector('strong em')?.textContent).toBe('and italic');
    expect(root.querySelector('a strong')?.textContent).toBe('link');
    expect(root.querySelector('a')?.href).toBe('https://example.com/cut(1)');
    expect(root.querySelectorAll('li')).toHaveLength(4);
    expect(root.querySelector('img')?.alt).toBe('Reference [A]');
    expect(readEditor(root, images)).toEqual({ images, markdown });
    root.querySelector('img')!.remove();
    expect(readEditor(root, images).images).toEqual({});
  });

  it('retains intentional blank paragraphs between instructions', () => {
    const root = document.createElement('div');

    root.innerHTML = 'Cut<div><br></div><div>Part</div><div>End</div>';

    const notes = readEditor(root, {});
    const reopened = render(notes.markdown);

    expect(reopened.innerHTML).toBe('<p>Cut</p><p><br></p><p>Part</p><p>End</p>');
    expect(readEditor(reopened, {})).toEqual(notes);
  });

  it('keeps emphasis balanced in multi-line headings', () => {
    const root = document.createElement('div');

    root.innerHTML = '<h2><i>A<br></i><i>B</i></h2>';
    expect(readEditor(root, {}).markdown).toBe('## _A_\n\n## _B_');
  });

  it.each(['ol', 'ul'])('preserves soft breaks inside %s items', (tag) => {
    const root = document.createElement('div');

    root.innerHTML = `<${tag}><li>A<br>B</li><li>C</li></${tag}>`;

    const notes = readEditor(root, {});
    const reopened = render(notes.markdown);

    expect(reopened.innerHTML).toBe(root.innerHTML);
    expect(readEditor(reopened, {})).toEqual(notes);
  });

  it('retains both lines of a link across a soft break', () => {
    const root = document.createElement('div');

    root.innerHTML = '<a href="https://example.com/design">Project A<br>Plans</a>';

    const notes = readEditor(root, {});
    const reopened = render(notes.markdown);

    expect(Array.from(reopened.querySelectorAll('a'), (a) => [a.textContent, a.href])).toEqual([
      ['Project A', 'https://example.com/design'],
      ['Plans', 'https://example.com/design'],
    ]);
    expect(reopened.querySelector('br')).not.toBeNull();
    expect(readEditor(reopened, {})).toEqual(notes);
  });

  it('round-trips a linked picture and browser-generated inline style spans', () => {
    const linked = '[![Photo](notes:photo)](https://example.com)';
    const root = render(linked);

    expect(root.querySelector('a img')).not.toBeNull();

    const span = document.createElement('span');

    span.textContent = 'sample';
    span.style.fontStyle = 'italic';
    span.style.fontWeight = 'bold';
    root.append(span);
    expect(readEditor(root, images).markdown).toBe(linked + '\n\n**_sample_**');
  });

  it('keeps literal Markdown punctuation and mixed browser paragraphs as text', () => {
    const editor = document.createElement('div');

    editor.append('## literal');
    for (const line of ['- written by hand', '1. numbered', '* _ [link](mailto:x) ! \\']) {
      const block = document.createElement('div');

      block.textContent = line;
      editor.append(block);
    }

    const notes = readEditor(editor, images);
    const reopened = render(notes.markdown);

    expect(reopened.querySelector('h2,ul,ol,a,b,strong,i,em')).toBeNull();
    expect(reopened.textContent).toBe(editor.textContent);
    expect(readEditor(reopened, images)).toEqual(notes);
  });

  it('clears a note when deletion leaves only the browser’s empty list or formatting', () => {
    const root = document.createElement('div');

    root.innerHTML = '<ul><li><b><br></b></li></ul>';
    expect(readEditor(root, images)).toEqual({ images: {}, markdown: '' });
  });

  it('renders untrusted markup, unsupported URLs and missing image references as literal text', () => {
    const value = '<b>wood & metal</b> [x](file:///tmp/x) ![y](https://example.com/image.png) ![z](notes:missing)';
    const root = render(value);

    expect(root.textContent).toBe(value);
    expect(root.querySelector('b,a,img')).toBeNull();
    expect(render(readEditor(root, images).markdown).textContent).toBe(value);
  });

  it.each(['http://example.com', 'https://example.com/?a=1&b=2', 'mailto:studio@example.com'])('accepts %s', (url) => {
    expect(safeLink(url)).toBe(true);
  });

  it.each(['#here', '//example.com', 'file:///local', 'data:text/plain,hello', 'javascript:void(0)', 'https://'])(
    'rejects %s',
    (url) => expect(safeLink(url)).toBe(false),
  );
});

it.each([2, 3, 4, 5])('retains %i consecutive soft breaks in a single editable paragraph', (count) => {
  const editor = document.createElement('div');

  editor.innerHTML = '<p>A' + '<br>'.repeat(count) + 'B</p>';

  const notes = readEditor(editor, {});
  const reopened = render(notes.markdown);

  expect(reopened.innerHTML).toBe(editor.innerHTML);
  expect(readEditor(reopened, {})).toEqual(notes);
});
