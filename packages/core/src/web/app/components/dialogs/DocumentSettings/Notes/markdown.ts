import { type FileNotes, validImageId } from '@core/app/svgedit/fileNotes/storage';

export const safeLink = (value: string): boolean => {
  if (!/^(https?:\/\/|mailto:)/i.test(value) || /[\s<>]/.test(value)) return false;

  try {
    const url = new URL(value);

    return Boolean(url.pathname || url.host);
  } catch {
    return false;
  }
};

const escapeText = (s: string) => s.replace(/[\\*_![\]]/g, '\\$&');
const unescapeText = (s: string) => s.replace(/\\([\\*_![\]()#.-])/g, '$1');
const escapeDestination = (s: string) => s.replace(/[\\()]/g, '\\$&');
const escapeLineStart = (s: string) => s.replace(/^(##|-)(?= )/gm, '\\$1').replace(/^(\d+)\.(?= )/gm, '$1\\.');

export const makeImage = (id: string, url: string, alt: string): HTMLImageElement => {
  const image = document.createElement('img');

  image.dataset.noteId = id;
  image.alt = alt;
  image.src = url;

  return image;
};

// Match only the inline vocabulary. Everything between tokens is appended as a text node.
// An image can itself be the label of a link. Other links cannot nest.
const tokens =
  /\\[\\*_![\]()#.-]|(!?)\[((?:\\.|!\[(?:\\.|[^\\[\]\n])*\]\(notes:[a-zA-Z0-9-]{1,64}\)|[^\\[\]\n])*)\]\(((?:\\.|[^\\()\s])*)\)|\*\*|_|\n/g;

const appendInline = (root: HTMLElement, source: string, images: FileNotes['images']) => {
  const marks: Array<{ element: HTMLElement; marker: string }> = [];
  const current = () => marks.at(-1)?.element || root;
  let start = 0;

  for (const token of source.matchAll(tokens)) {
    current().append(source.slice(start, token.index));

    const [raw, image, label, dest] = token;

    start = token.index! + raw.length;

    if (raw[0] === '\\') {
      current().append(raw.slice(1));
    } else if (raw === '\n') {
      current().append(document.createElement('br'));
    } else if (dest !== undefined) {
      const url = unescapeText(dest);
      const id = url.slice('notes:'.length);

      if (image && url.startsWith('notes:') && validImageId(id) && Object.hasOwn(images, id)) {
        current().append(makeImage(id, images[id], unescapeText(label)));
      } else if (!image && safeLink(url)) {
        const link = document.createElement('a');

        link.href = url;
        appendInline(link, label, images);
        current().append(link);
      } else {
        current().append(raw);
      }
    } else if (marks.at(-1)?.marker === raw) {
      marks.pop();
    } else if (marks.some(({ marker }) => marker === raw)) {
      current().append(raw);
    } else {
      const element = document.createElement(raw === '**' ? 'strong' : 'em');

      current().append(element);
      marks.push({ element, marker: raw });
    }
  }

  current().append(source.slice(start));
  // Leave an unmatched delimiter visible, including one a user typed literally in another editor.
  for (const { element, marker } of marks.reverse()) element.replaceWith(marker, ...Array.from(element.childNodes));
};

export const renderMarkdown = ({ images, markdown }: FileNotes): DocumentFragment => {
  const fragment = document.createDocumentFragment();
  let paragraph: string[] = [];
  let blanks = 0;
  let list: HTMLElement | null = null;
  const flushParagraph = () => {
    if (!paragraph.length) return;

    const p = document.createElement('p');

    appendInline(p, paragraph.join('\n'), images);
    fragment.append(p);
    paragraph = [];
  };

  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const item = line.match(/^(-|\d+\.) (.*)$/);

    if (line !== '') blanks = 0;

    if (item) {
      flushParagraph();

      const tag = item[1] === '-' ? 'ul' : 'ol';

      if (!list || fragment.lastElementChild?.localName !== tag) {
        list = document.createElement(tag);
        fragment.append(list);
      }

      const li = document.createElement('li');

      const indent = ' '.repeat(item[1].length + 1);
      let text = item[2];

      while (lines[i + 1]?.startsWith(indent)) text += '\n' + lines[++i].slice(indent.length);

      appendInline(li, text, images);
      list.append(li);
    } else {
      list = null;

      if (line.startsWith('## ')) {
        flushParagraph();

        const heading = document.createElement('h2');

        appendInline(heading, line.slice(3), images);
        fragment.append(heading);
      } else if (line === '') {
        flushParagraph();
        blanks += 1;

        if (blanks % 2 === 0) {
          const empty = document.createElement('p');

          empty.append(document.createElement('br'));
          fragment.append(empty);
        }
      } else {
        // A line containing the Markdown hard-break marker keeps consecutive
        // soft breaks inside one paragraph, distinct from empty paragraphs.
        paragraph.push(line === '  ' ? '' : line);
      }
    }
  }
  flushParagraph();

  return fragment;
};

const blockTags = new Set(['p', 'div', 'h2', 'ul', 'ol']);

export const readEditor = (root: HTMLElement, assets: FileNotes['images']): FileNotes => {
  const images: FileNotes['images'] = Object.create(null);

  // Delimiters must balance on each line when heading blocks are serialized separately.
  const mark = (text: string, marker: string) =>
    text
      .split('\n')
      .map((line) => (line ? marker + line + marker : ''))
      .join('\n');

  const inline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeText((node.textContent ?? '').replace(/\u00A0/g, ' '));

    if (!(node instanceof HTMLElement)) return '';

    const tag = node.localName;

    if (tag === 'br') return '\n';

    if (tag === 'img') {
      // Some editing engines retain only src when copying or undoing an inline image.
      const id = node.dataset.noteId || Object.keys(assets).find((key) => assets[key] === node.getAttribute('src'));

      if (!id || !Object.hasOwn(assets, id)) return '';

      images[id] = assets[id];

      return `![${escapeText((node.getAttribute('alt') || '').replace(/[\r\n]+/g, ' '))}](notes:${id})`;
    }

    const content = Array.from(node.childNodes).map(inline).join('');

    if (!content) return '';

    if (tag === 'span') {
      const { fontStyle, fontWeight } = node.style;
      const styled = fontStyle === 'italic' ? mark(content, '_') : content;

      return fontWeight === 'bold' || Number(fontWeight) >= 600 ? mark(styled, '**') : styled;
    }

    if (tag === 'b' || tag === 'strong') return mark(content, '**');

    if (tag === 'i' || tag === 'em') return mark(content, '_');

    if (tag === 'a') {
      const href = node.getAttribute('href') ?? '';

      if (safeLink(href)) {
        // The inline grammar ends at a line break. Keep each line independently clickable.
        return content
          .split('\n')
          .map((line) => (line ? `[${line}](${escapeDestination(href)})` : ''))
          .join('\n');
      }
    }

    return content;
  };

  // Browsers mix top-level text, <div>, <p>, and lists after Enter or a formatBlock command.
  const blocks = (parent: HTMLElement): string => {
    const parts: string[] = [];
    let run = '';
    const flush = () => {
      const text = run.replace(/\n+$/, '');

      if (text) parts.push(escapeLineStart(parent.localName === 'h2' ? text : text.replace(/\n(?=\n)/g, '\n  ')));

      run = '';
    };

    for (const node of Array.from(parent.childNodes)) {
      if (!(node instanceof HTMLElement) || !blockTags.has(node.localName)) {
        run += inline(node);
        continue;
      }

      flush();

      if (node.localName === 'ul' || node.localName === 'ol') {
        const lines = Array.from(node.querySelectorAll('li')).map((li, i) => {
          const text = Array.from(li.childNodes)
            .filter((child) => !(child instanceof HTMLElement && ['ol', 'ul'].includes(child.localName)))
            .map(inline)
            .join('')
            .replace(/\n+$/, '');
          const prefix = node.localName === 'ol' ? `${i + 1}. ` : '- ';

          return prefix + text.replaceAll('\n', '\n' + ' '.repeat(prefix.length));
        });

        parts.push(lines.join('\n'));
      } else {
        const body = blocks(node);

        if (!body && node.childNodes.length === 1 && node.firstChild?.nodeName === 'BR') {
          // An empty paragraph between two ordinary paragraphs adds another pair of newlines.
          parts.push('');
        } else if (body) {
          parts.push(
            node.localName === 'h2'
              ? body
                  .split('\n')
                  .map((line) => `## ${line}`)
                  .join('\n\n')
              : body,
          );
        }
      }
    }
    flush();

    return parts.join('\n\n');
  };

  const markdown = blocks(root);

  return { images, markdown: root.textContent?.trim() || Object.keys(images).length ? markdown : '' };
};
