import type { MenuItemKey } from '@core/app/constants/menuItems';
import { menuItems } from '@core/app/constants/menuItems';
import type { ILang } from '@core/interfaces/ILang';

/**
 * One key combination, as tokens: `Mod` (⌘ on macOS, Ctrl elsewhere), `Alt`, `Shift`, `Ctrl` (Control on
 * every OS) and plain keys (`S`, `+`, `F1`, `Escape`, `Backspace`, `Delete`, `ArrowKeys`), or `SpaceDrag`.
 */
export type KeyCombo = string[];

/** Every combination that runs the action (shown as alternatives). */
export type Binding = KeyCombo[];

export interface ShortcutRow {
  desktop?: Binding;
  /** Only the desktop app has it (tabs). */
  desktopOnly?: boolean;
  id: string;
  label: (lang: ILang) => string;
  /** Native menu id whose accelerators `desktop` must contain (checked by the apps/app tests). */
  nativeId?: string;
  web?: Binding;
}

export interface ShortcutGroup {
  id: 'edit' | 'file' | 'machines' | 'tools' | 'view';
  rows: ShortcutRow[];
  title: (lang: ILang) => string;
}

// `Alt+µ` / `Alt+Dead` are what macOS reports for ⌥M / ⌥N, the same key press
const isAlias = (combo: KeyCombo) => combo.some((key) => key === 'µ' || key === 'Dead');

/** The web app's binding, read from the shortcuts the web app registers (apps/web/src/shortcuts.ts). */
export const fromMenuItem = (key: MenuItemKey): Binding => {
  const item = menuItems[key];

  if (!item) return [];

  return item.shortcut
    .map((shortcut) => shortcut.split(item.splitKey))
    .filter((combo) => !isAlias(combo))
    .map((combo) =>
      combo.map((part) => {
        if (part === 'Fnkey') return 'Mod';

        return part.length === 1 ? part.toUpperCase() : part;
      }),
    );
};

const keys = (...combos: string[]): Binding => combos.map((combo) => combo.split(' '));

/**
 * Rows for both apps. `web` comes from menuItems where the web app registers the key there; `desktop`
 * is what the desktop app's native menu (menu-manager.ts, menu/fileMenu.ts) binds, checked against it
 * by apps/app/src/node/menu-manager.spec.ts. Keys the editor itself listens to in both apps
 * (svg-editor.ts, actions/global.ts, registerCanvasShortcuts.ts, the toolbar and top bar buttons) are
 * the same in both.
 */
export const getShortcutGroups = (): ShortcutGroup[] => {
  const both = (binding: Binding) => ({ desktop: binding, web: binding });

  return [
    {
      id: 'file',
      rows: [
        {
          desktop: keys('Mod N'),
          id: 'new',
          label: (l) => l.topbar.menu.clear_scene,
          nativeId: 'CLEAR_SCENE',
          web: fromMenuItem('clear_scene'),
        },
        { ...both(fromMenuItem('open')), id: 'open', label: (l) => l.topbar.menu.open, nativeId: 'OPEN' },
        { ...both(fromMenuItem('import')), id: 'import', label: (l) => l.topbar.menu.import, nativeId: 'IMPORT' },
        {
          ...both(fromMenuItem('save_scene')),
          id: 'save',
          label: (l) => l.topbar.menu.save_scene,
          nativeId: 'SAVE_SCENE',
        },
        {
          ...both(fromMenuItem('save_as')),
          id: 'save_as',
          label: (l) => l.topbar.menu.save_as,
          nativeId: 'SAVE_AS',
        },
        {
          ...both(fromMenuItem('export_flux_task')),
          id: 'export_flux_task',
          label: (l) => l.topbar.menu.export_flux_task,
          nativeId: 'EXPORT_FLUX_TASK',
        },
        {
          desktop: keys('Mod ,'),
          id: 'preferences',
          label: (l) => l.topbar.menu.preferences,
          nativeId: 'PREFERENCE',
          web: fromMenuItem('preferences'),
        },
        // Help > Find in Beam Studio… on desktop, first entry of the web menu (FindInBeamStudio/constants.ts)
        {
          desktop: keys('Mod K'),
          id: 'find',
          label: (l) => l.find_in_beam_studio.title,
          nativeId: 'FIND_IN_BEAM_STUDIO',
          web: keys('Mod /'),
        },
        {
          desktop: keys('Mod T'),
          desktopOnly: true,
          id: 'new_tab',
          label: (l) => l.keyboard_shortcuts.new_tab,
          nativeId: 'NEW_TAB',
        },
        {
          desktop: keys('Mod W'),
          desktopOnly: true,
          id: 'close_tab',
          label: (l) => l.keyboard_shortcuts.close_tab,
          nativeId: 'CLOSE_TAB',
        },
      ],
      title: (l) => l.topbar.menu.file,
    },
    {
      id: 'edit',
      rows: [
        { ...both(fromMenuItem('undo')), id: 'undo', label: (l) => l.topbar.menu.undo, nativeId: 'UNDO' },
        // the desktop app adds Ctrl+Y on Windows and Linux too, as a hidden menu item
        { ...both(fromMenuItem('redo')), id: 'redo', label: (l) => l.topbar.menu.redo, nativeId: 'REDO' },
        // the desktop app uses the system cut / copy / paste roles, which have the same keys
        { ...both(fromMenuItem('cut')), id: 'cut', label: (l) => l.topbar.menu.cut },
        { ...both(fromMenuItem('copy')), id: 'copy', label: (l) => l.topbar.menu.copy },
        { ...both(fromMenuItem('paste')), id: 'paste', label: (l) => l.topbar.menu.paste },
        {
          ...both(fromMenuItem('paste_in_place')),
          id: 'paste_in_place',
          label: (l) => l.topbar.menu.paste_in_place,
          nativeId: 'PASTE_IN_PLACE',
        },
        {
          ...both(fromMenuItem('duplicate')),
          id: 'duplicate',
          label: (l) => l.topbar.menu.duplicate,
          nativeId: 'DUPLICATE',
        },
        // svg-editor.ts listens to both keys
        { ...both(keys('Backspace', 'Delete')), id: 'delete', label: (l) => l.topbar.menu.delete },
        // actions/global.ts and svg-editor.ts
        { ...both(keys('Mod A')), id: 'select_all', label: (l) => l.topbar.menu.select_all, nativeId: 'SELECT_ALL' },
        { ...both(fromMenuItem('group')), id: 'group', label: (l) => l.topbar.menu.group, nativeId: 'GROUP' },
        {
          ...both(fromMenuItem('ungroup')),
          id: 'ungroup',
          label: (l) => l.topbar.menu.ungroup,
          nativeId: 'UNGROUP',
        },
      ],
      title: (l) => l.topbar.menu.edit,
    },
    {
      id: 'view',
      rows: [
        // zoom: actions/global.ts in both apps; Fit to window: menuItems on the web, actions/global.ts on desktop
        { ...both(fromMenuItem('zoom_in')), id: 'zoom_in', label: (l) => l.topbar.menu.zoom_in, nativeId: 'ZOOM_IN' },
        {
          ...both(fromMenuItem('zoom_out')),
          id: 'zoom_out',
          label: (l) => l.topbar.menu.zoom_out,
          nativeId: 'ZOOM_OUT',
        },
        {
          ...both(keys('Mod 0')),
          id: 'fit_to_window',
          label: (l) => l.topbar.menu.fit_to_window,
          nativeId: 'FITS_TO_WINDOW',
        },
        // canvasStore.spaceKey, held down while dragging
        { ...both(keys('SpaceDrag')), id: 'pan_canvas', label: (l) => l.keyboard_shortcuts.pan_canvas },
        // svg-editor.ts
        { ...both(keys('L')), id: 'layers', label: (l) => l.topbar.menu.tab_layers },
        { ...both(keys('O')), id: 'objects', label: (l) => l.topbar.menu.tab_objects },
        // registerCanvasShortcuts.ts, in Path Preview
        { ...both(keys('Escape')), id: 'end_path_preview', label: (l) => l.keyboard_shortcuts.end_path_preview },
      ],
      title: (l) => l.topbar.menu.view,
    },
    {
      id: 'tools',
      rows: [
        // registerCanvasShortcuts.ts, except T (the text button in DrawingToolButtonGroup)
        { ...both(keys('V')), id: 'select', label: (l) => l.beambox.left_panel.label.cursor },
        { ...both(keys('I')), id: 'image', label: (l) => l.beambox.left_panel.label.photo },
        {
          ...both(keys('T')),
          id: 'text',
          label: (l) => `${l.beambox.left_panel.label.text} / ${l.beambox.left_panel.label.fit_text}`,
        },
        { ...both(keys('E')), id: 'elements', label: (l) => l.beambox.left_panel.label.elements },
        { ...both(keys('M')), id: 'rectangle', label: (l) => l.beambox.left_panel.label.rect },
        { ...both(keys('C')), id: 'oval', label: (l) => l.beambox.left_panel.label.oval },
        { ...both(keys('\\')), id: 'line', label: (l) => l.beambox.left_panel.label.line },
        { ...both(keys('P')), id: 'pen', label: (l) => l.beambox.left_panel.label.pen },
        // SvgEditor/MeasureTool
        { ...both(keys('R')), id: 'measure', label: (l) => l.measure_tool.title },
        // svg-editor.ts
        { ...both(keys('Escape')), id: 'return_to_select', label: (l) => l.keyboard_shortcuts.return_to_select },
        { ...both(keys('ArrowKeys')), id: 'move_selection', label: (l) => l.keyboard_shortcuts.move_selection },
        { ...both(keys('ArrowKeys')), id: 'scroll_canvas', label: (l) => l.keyboard_shortcuts.scroll_canvas },
        { ...both(keys('Shift ArrowKeys')), id: 'larger_step', label: (l) => l.keyboard_shortcuts.larger_step },
        { ...both(keys('+', '=')), id: 'more_sides', label: (l) => l.keyboard_shortcuts.more_sides },
        { ...both(keys('-')), id: 'fewer_sides', label: (l) => l.keyboard_shortcuts.fewer_sides },
      ],
      title: (l) => l.topbar.menu.tools.title,
    },
    {
      id: 'machines',
      rows: [
        {
          desktop: keys('Mod M'),
          id: 'machine_setup',
          label: (l) => l.topbar.menu.add_new_machine,
          nativeId: 'ADD_NEW_MACHINE',
          web: fromMenuItem('add_new_machine'),
        },
        // FrameButton.tsx / GoButton.tsx
        { ...both(keys('F1')), id: 'framing', label: (l) => l.topbar.frame_task },
        { ...both(keys('F2')), id: 'start_job', label: (l) => l.tutorial.newInterface.start_work },
      ],
      title: (l) => l.topbar.menu.machines,
    },
  ];
};

/** Same combinations in the same order. */
export const isSameBinding = (a: Binding = [], b: Binding = []): boolean =>
  a.length === b.length && a.every((combo, i) => combo.join(' ') === b[i].join(' '));
