import React from 'react';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const mockImportRecipeBuild = jest.fn();
const mockPopUp = jest.fn();
const mockWorkarea = { height: 4000, width: 4000 };
const mockGetFontObj = jest.fn();

jest.mock('./exportToCanvas', () => ({
  importRecipeBuild: (...args: any[]) => mockImportRecipeBuild(...args),
}));
jest.mock('./useWorkareaSize', () => () => mockWorkarea);
jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));
jest.mock('@core/app/widgets/DraggableModal', () => ({ children, closable, footer, onCancel, title }: any) => (
  <div data-testid="modal">
    <h1>{title}</h1>
    {closable !== false && <button aria-label="Close" onClick={() => onCancel()} type="button" />}
    <button data-testid="ime-escape" onClick={() => onCancel({ nativeEvent: { isComposing: true } })} type="button" />
    {children}
    {footer}
  </div>
));
jest.mock('@core/app/widgets/AntdSelect', () => ({ id, onChange, options, value, ...rest }: any) => (
  <select
    aria-describedby={rest['aria-describedby']}
    aria-invalid={rest['aria-invalid']}
    id={id}
    onChange={(e) => onChange(e.target.value)}
    value={value}
  >
    {options.map((option: any) => (
      <option key={option.value} value={option.value}>
        {option.label}
      </option>
    ))}
  </select>
));
jest.mock('@core/helpers/fonts/renderTextOptions', () => ({
  fontFamilySelectFilterOption: () => true,
  getFontFamilyOptions: (families: string[]) => families.map((family) => ({ label: family, value: family })),
}));
jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  __esModule: true,
  default: {
    fontNameMap: new Map(),
    getFontOfPostscriptName: (postscriptName: string) => ({ family: 'X', postscriptName }),
    requestAvailableFontFamilies: () => ['Noto Sans', 'Noto Sans TC', 'lobster'],
    requestFontsOfTheFontFamily: (family: string) => [
      { family, italic: true, postscriptName: `${family}-Italic`, weight: 400 },
      { family, italic: false, postscriptName: `${family}-Regular`, weight: 400 },
    ],
  },
  getFontObj: (...args: any[]) => mockGetFontObj(...args),
}));
jest.mock('@core/helpers/fonts/getDefaultFont', () => () => ({
  font_family: 'Noto Sans',
  font_postscriptName: 'NotoSans-Regular',
}));

import { forgetAllSettings, getRememberedSettings } from '@core/app/components/Generators/rememberedSettings';

import RecipeGenerator, { DISCARD_ALERT_ID } from './RecipeGenerator';
import { RECIPES } from './recipes';
import { useCoasterStore, useNameplateStore } from './useRecipeStore';

/** Boxes for every glyph; the Latin face cannot draw CJK, the TC face can */
const fakeFont = (cjk: boolean) => ({
  hasGlyphForCodePoint: (codePoint: number) => cjk || codePoint < 0x3000,
  layout: (text: string) => ({
    glyphs: Array.from(text, () => ({
      path: {
        transform: (_a: number, _b: number, _c: number, _d: number, e: number, f: number) => ({
          toSVG: () => `M${e},${f - 700}L${e + 600},${f - 700}L${e + 600},${f}L${e},${f}Z`,
        }),
      },
    })),
    positions: Array.from(text, () => ({ xAdvance: 650, xOffset: 0, yOffset: 0 })),
  }),
});

const importButton = () => screen.getByRole('button', { name: 'Import to Canvas' });
const designView = () => fireEvent.click(screen.getByRole('button', { name: 'Design' }));
const preview = () => screen.getByRole('img', { name: /Generator,/ });
const sizeInput = () => screen.getByRole('textbox', { name: /Diameter|Side/ });

const renderCoaster = (form = RECIPES.coaster.getDefaults()) => {
  const onClose = jest.fn();

  useCoasterStore.getState().open(form);
  render(<RecipeGenerator onClose={onClose} recipe="coaster" />);

  return onClose;
};

const renderNameplate = (form = RECIPES.nameplate.getDefaults()) => {
  const onClose = jest.fn();

  useNameplateStore.getState().open(form);
  render(<RecipeGenerator onClose={onClose} recipe="nameplate" />);

  return onClose;
};

const ready = () => waitFor(() => expect(importButton()).toBeEnabled());

describe('RecipeGenerator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    forgetAllSettings();
    mockWorkarea.width = 4000;
    mockWorkarea.height = 4000;
    mockImportRecipeBuild.mockResolvedValue(true);
    mockGetFontObj.mockImplementation(async ({ postscriptName }) => fakeFont(postscriptName.includes('TC')));
  });

  afterEach(() => {
    useCoasterStore.getState().close();
    useNameplateStore.getState().close();
  });

  test('combines a border with a single ornament and returns to the form without losing the design', async () => {
    renderNameplate();
    await ready();
    fireEvent.click(screen.getByRole('button', { name: /Trim/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Double' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Laurel' }));

    const width = screen.getByRole('slider', { name: 'Ornament width' });

    expect(width).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Match lettering width' }));
    expect(width).toBeEnabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Side lines' }));
    expect(screen.getByRole('slider', { name: 'Ornament width' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Match lettering width' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Side lines' }));
    expect(screen.getByRole('slider', { name: 'Ornament width' })).toBeEnabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Bottom' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Edge inset' }), { target: { value: '1.5' } });
    await ready();
    expect(useNameplateStore.getState().form).toMatchObject({
      frame: 'double',
      trim: { accent: 'laurel', inset: 1.5, position: 'bottom' },
    });
    designView();
    expect(preview().querySelectorAll('[data-operation="engrave"]')).toHaveLength(4);

    const view = preview().getAttribute('viewBox');

    fireEvent.click(screen.getByRole('button', { name: 'Zoom In' }));
    expect(preview().getAttribute('viewBox')).not.toEqual(view);
    fireEvent.click(screen.getByRole('button', { name: 'Reset View' }));
    expect(preview().getAttribute('viewBox')).toEqual(view);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Back' }), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /Trim/ }));
    expect(screen.getByRole('radio', { name: 'Bottom' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Reset trim' }));
    await ready();
    expect(preview().querySelectorAll('[data-operation="engrave"]')).toHaveLength(1);
  });

  test('cup preview measures only the border and leaves the imported drawing alone', async () => {
    renderCoaster({ ...RECIPES.coaster.getDefaults(), frame: 'line', shape: 'hexagon', trim: { accent: 'alpine' } });
    await ready();

    const readyBuild = useCoasterStore.getState().result?.build;

    fireEvent.click(screen.getByRole('button', { name: /Trim/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cup base' }));
    expect(screen.getByText(/Max. cup base/)).toBeInTheDocument();
    expect(screen.getByText('Clearance per side 2.2 mm')).toBeInTheDocument();
    expect(screen.getByText('Left per side after allowance 0.2 mm')).toBeInTheDocument();
    designView();
    expect(screen.queryByText(/Max. cup base/)).toBeNull();
    expect(preview().querySelectorAll('[data-operation="engrave"]')).toHaveLength(3);
    expect(useCoasterStore.getState().result?.build).toBe(readyBuild);
  });

  describe('coaster', () => {
    test('uses the bundled Lobster face when the online catalog has the same family', async () => {
      renderCoaster({ ...RECIPES.coaster.getDefaults(), text: 'Happy' });

      const font = screen.getByRole('combobox', { name: 'Font' });

      expect(screen.getAllByRole('option', { name: /^lobster$/i })).toHaveLength(1);
      fireEvent.change(font, { target: { value: 'Lobster' } });
      await waitFor(() =>
        expect(mockGetFontObj).toHaveBeenCalledWith(
          expect.objectContaining({ family: 'Lobster', postscriptName: 'Lobster-Regular' }),
        ),
      );
      await waitFor(() => expect(importButton()).toBeEnabled());
    });
    test('opens on a 90 mm circle with the leaf, no text and no font request', async () => {
      renderCoaster();

      expect(screen.getByRole('heading', { name: /^Coaster Generator/ })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Circle' })).toBeChecked();
      expect(sizeInput()).toHaveValue('90');
      expect(screen.getByRole('radio', { name: 'Leaf' })).toBeChecked();
      expect(screen.getByRole('textbox', { name: 'Text (optional)' })).toHaveValue('');
      expect(screen.queryByRole('combobox', { name: 'Font' })).not.toBeInTheDocument();
      expect(screen.getByText('90 × 90 mm')).toBeInTheDocument();
      await ready();
      expect(screen.getByRole('button', { name: 'Wood preview', pressed: true })).toBeInTheDocument();
      expect(preview().querySelector('pattern image')).toBeInTheDocument();
      designView();
      expect(screen.getByText('Engrave')).toBeInTheDocument();
      expect(screen.getByText('Cut')).toBeInTheDocument();

      const drawing = preview();

      expect(drawing).toHaveAccessibleName('Coaster Generator, Design Preview: 90 × 90 mm. Engrave, Cut');
      expect(drawing.querySelectorAll('[data-operation="engrave"]')).toHaveLength(1);
      expect(drawing.querySelectorAll('[data-operation="cut"]')).toHaveLength(1);
      expect(mockGetFontObj).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Reset to default' })).toBeDisabled();
    });

    test.each([
      ['39', 'Enter a value from 40 to 150 mm.'],
      ['151', 'Enter a value from 40 to 150 mm.'],
      ['', 'Enter a value from 40 to 150 mm.'],
      ['abc', 'Enter a value from 40 to 150 mm.'],
      ['90.25', 'Use at most one decimal place.'],
    ])('keeps %p visible, explains it and blocks Import', async (value, message) => {
      renderCoaster();
      await ready();

      fireEvent.change(sizeInput(), { target: { value } });

      expect(sizeInput()).toHaveValue(value);
      expect(sizeInput()).toHaveAttribute('aria-invalid', 'true');
      expect(sizeInput()).toHaveAccessibleDescription(message);
      expect(importButton()).toBeDisabled();
      // the last valid drawing stays, dimmed and labelled
      expect(screen.getByText('Previous preview')).toBeInTheDocument();
      expect(screen.getByText('90 × 90 mm')).toBeInTheDocument();
    });

    test('a design larger than the work area cannot be imported', async () => {
      mockWorkarea.width = 800;
      renderCoaster();

      expect(await screen.findByRole('alert')).toHaveTextContent('This design exceeds the work area. Reduce its size.');
      expect(importButton()).toBeDisabled();

      fireEvent.change(sizeInput(), { target: { value: '80' } });

      await ready();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    test('the size field follows the shape and keeps its value', () => {
      renderCoaster();

      fireEvent.change(sizeInput(), { target: { value: '80' } });
      fireEvent.click(screen.getByRole('radio', { name: 'Rounded square' }));

      expect(screen.getByRole('textbox', { name: 'Side (mm)' })).toHaveValue('80');
    });

    test('entering text shows the font picker on the editor default font', async () => {
      renderCoaster();

      fireEvent.change(screen.getByRole('textbox', { name: 'Text (optional)' }), { target: { value: 'Tea' } });

      expect(screen.getByRole('combobox', { name: 'Font' })).toHaveDisplayValue('Default (Noto Sans)');
      await ready();
      expect(mockGetFontObj).toHaveBeenCalledWith({ family: 'X', postscriptName: 'NotoSans-Regular' });
      designView();
      expect(preview().querySelectorAll('[data-operation="engrave"]')).toHaveLength(2);
    });

    test('edits size and artwork independently and hides engraving for a blank coaster', async () => {
      renderCoaster();
      fireEvent.click(screen.getByRole('radio', { name: 'Coffee' }));
      fireEvent.click(screen.getByRole('button', { name: '100 mm' }));
      await ready();

      const result = useCoasterStore.getState().result;

      expect(useCoasterStore.getState().form).toMatchObject({ motif: 'coffee', size: '100' });
      designView();
      expect(useCoasterStore.getState().result).toBe(result);
      expect(preview().querySelector('[data-operation="engrave"]')).toHaveAttribute('d', result!.build.engrave[0]);
      fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Motif' })).getByRole('radio', { name: 'None' }));
      await ready();
      expect(screen.queryByText('Engrave')).not.toBeInTheDocument();
      expect(preview().querySelectorAll('path')).toHaveLength(1);
      expect(screen.getByRole('button', { name: '100 mm', pressed: true })).toBeInTheDocument();
    });

    test('preserves the last drawn dimensions when a valid size accompanies an invalid edit', async () => {
      renderCoaster();
      await ready();
      fireEvent.change(screen.getByRole('textbox', { name: 'Text (optional)' }), { target: { value: 'a'.repeat(41) } });
      fireEvent.click(screen.getByRole('button', { name: '110 mm' }));

      expect(preview()).toHaveAccessibleName(/Previous preview: 90 × 90 mm/);
      expect(importButton()).toBeDisabled();
    });

    test('Import commits the previewed build, remembers the settings and closes', async () => {
      const onClose = renderCoaster();

      fireEvent.change(sizeInput(), { target: { value: '80' } });
      await ready();
      fireEvent.click(importButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(mockImportRecipeBuild).toHaveBeenCalledWith(
        'coaster',
        expect.objectContaining({ cut: [expect.any(String)], heightMm: 80, widthMm: 80 }),
      );
      expect(getRememberedSettings('coaster')).toEqual({ ...RECIPES.coaster.getDefaults(), size: '80' });
    });

    test('a second click during the import does not import twice, and Cancel waits', async () => {
      let finish!: (value: boolean) => void;

      mockImportRecipeBuild.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));

      const onClose = renderCoaster();

      await ready();

      const button = importButton();

      fireEvent.click(button);
      fireEvent.click(button);

      expect(mockImportRecipeBuild).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
      expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Importing to canvas…');

      await act(async () => finish(true));

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('a failed import keeps the form, remembers nothing and offers Retry', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockImportRecipeBuild.mockRejectedValueOnce(new Error('boom'));

      const onClose = renderCoaster();

      await ready();
      fireEvent.click(importButton());

      expect(await screen.findByText("Couldn't import this design.")).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(getRememberedSettings('coaster')).toBeUndefined();

      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(mockImportRecipeBuild).toHaveBeenCalledTimes(2);
    });

    test('Cancel leaves at once while nothing changed', () => {
      const onClose = renderCoaster();

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('Cancel, Close and Esc ask before dropping changes; Keep editing is the default', () => {
      const onClose = renderCoaster();

      fireEvent.change(sizeInput(), { target: { value: '100' } });
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));

      expect(onClose).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({ id: DISCARD_ALERT_ID, message: 'Discard changes to this design?' }),
      );

      const { buttons } = mockPopUp.mock.calls[0][0];

      expect(buttons[0]).toMatchObject({ autoFocus: true, isDismiss: true, label: 'Keep editing' });
      expect(buttons[1]).toMatchObject({ label: 'Discard' });

      buttons[1].onClick();

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('Esc that ends an IME composition does not close the dialog', () => {
      const onClose = renderCoaster();

      fireEvent.click(screen.getByTestId('ime-escape'));

      expect(onClose).not.toHaveBeenCalled();
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('Reset asks, then restores the factory defaults', async () => {
      renderCoaster({ ...RECIPES.coaster.getDefaults(), motif: 'none', size: '120' });

      fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));

      const { buttons, message } = mockPopUp.mock.calls[0][0];

      expect(message).toBe('Reset the current settings to their defaults?');
      act(() => buttons[1].onClick());

      expect(sizeInput()).toHaveValue('90');
      expect(screen.getByRole('radio', { name: 'Leaf' })).toBeChecked();
      expect(getRememberedSettings('coaster')).toBeUndefined();
    });
  });

  describe('nameplate', () => {
    test('opens on the sample name, 120 × 40 mm, no holes', async () => {
      renderNameplate();

      expect(screen.getByRole('heading', { name: /^Nameplate Generator/ })).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Studio');
      expect(screen.getByRole('combobox', { name: 'Font' })).toHaveDisplayValue('Default (Noto Sans)');
      expect(screen.getByRole('textbox', { name: 'Width (mm)' })).toHaveValue('120');
      expect(screen.getByRole('textbox', { name: 'Height (mm)' })).toHaveValue('40');
      expect(
        within(screen.getByRole('radiogroup', { name: 'Mounting holes' })).getByRole('radio', { name: 'None' }),
      ).toBeChecked();
      expect(screen.getByRole('radiogroup', { name: 'Mounting holes' })).not.toHaveAccessibleDescription();

      await ready();
      expect(preview()).toHaveAccessibleName(/120 × 40 mm/);
      expect(screen.getByRole('button', { name: '120 × 40 mm', pressed: true })).toBeInTheDocument();
    });

    test('two holes add two cut contours', async () => {
      renderNameplate();
      await ready();

      fireEvent.click(screen.getByRole('radio', { name: 'Two holes' }));

      expect(screen.getByRole('radiogroup', { name: 'Mounting holes' })).toHaveAccessibleDescription(
        '4 mm holes, 6 mm from each end',
      );
      fireEvent.click(screen.getByRole('button', { name: '160 × 50 mm' }));
      await ready();
      expect(useNameplateStore.getState().form).toMatchObject({
        height: '50',
        holes: 'pair',
        text: 'Studio',
        width: '160',
      });

      const build = useNameplateStore.getState().result!.build;

      expect(build.cut).toHaveLength(3);
      expect(preview().querySelector('path[fill-rule="evenodd"]')).toHaveAttribute('d', build.cut.join(' '));
      designView();
      expect(preview().querySelectorAll('[data-operation="cut"]')).toHaveLength(3);
    });

    test('a blank name blocks Import and says why', async () => {
      renderNameplate();
      await ready();

      fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: '   ' } });

      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription('Enter a name.');
      expect(importButton()).toBeDisabled();
    });

    test('characters the font lacks ask for another face; choosing one that has them unblocks Import', async () => {
      renderNameplate();
      await ready();

      fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: '工作室' } });

      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Font' })).toHaveAccessibleDescription(
          'Choose a font that contains every character.',
        ),
      );
      expect(importButton()).toBeDisabled();
      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('工作室');

      fireEvent.change(screen.getByRole('combobox', { name: 'Font' }), { target: { value: 'Noto Sans TC' } });

      await ready();
      expect(useNameplateStore.getState().form.font).toEqual({
        family: 'Noto Sans TC',
        postscriptName: 'Noto Sans TC-Regular',
      });
    });

    test('a font that cannot load keeps every field and offers Retry', async () => {
      mockGetFontObj.mockResolvedValueOnce(undefined);
      renderNameplate();

      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Font' })).toHaveAccessibleDescription(
          'This font is unavailable. Choose another font or retry.',
        ),
      );
      expect(importButton()).toBeDisabled();

      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

      await ready();
      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Studio');
    });
  });
});
