import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import FnWrapper from '@core/app/actions/beambox/svgeditor-function-wrapper';
import { getToolbarShortcut as shortcut } from '@core/app/constants/menuItems';
import DimensionIcons from '@core/app/icons/dimension-panel/DimensionPanelIcons';
import ObjectIcons from '@core/app/icons/object-panel/ObjectPanelIcons';
import Icons from '@core/app/icons/top-bar/TopBarIcons';
import { getToolbarLabels } from '@core/app/lang/toolbarLabels';
import { groupSelectedElements, ungroupSelectedElement } from '@core/app/svgedit/group/group';
import historyUtils from '@core/app/svgedit/history/utils';
import { pasteWithDefaultPosition } from '@core/app/svgedit/operations/clipboard';
import { distributeSelectedElements } from '@core/app/svgedit/operations/distribute';
import { flipSelectedElements } from '@core/app/svgedit/operations/flip';
import { saveFile } from '@core/helpers/file/export';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { ILang } from '@core/interfaces/ILang';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import showWelcomePage from '../showWelcomePage';

import type { Tool } from './availability';

let canvas: ISVGCanvas;
let editor: ISVGEditor;

getSVGAsync(({ Canvas, Editor }) => {
  canvas = Canvas;
  editor = Editor;
});

interface Command {
  hint?: string;
  icon: typeof Icons.Open;
  label: string;
  run?: () => unknown;
  shortcut?: string;
}

export type MenuTool = 'align' | 'distribute' | 'file' | 'more';
export const menus = {
  align: ['top', 'middle', 'bottom', 'divider', 'left', 'center', 'right'],
  distribute: ['horizontal', 'vertical'],
  file: ['open', 'import'],
  more: ['copy', 'cut', 'paste', 'delete'],
} as const;

type MenuEntry = (typeof menus)[MenuTool][number];

export function getCommands(
  lang: ILang,
  web: boolean,
  cloud: boolean,
): Record<Exclude<MenuEntry, 'divider'> | Tool, Command> {
  const t = getToolbarLabels(lang);
  const m = lang.topbar.menu;
  const p = lang.beambox.right_panel.object_panel;

  return {
    align: { icon: ObjectIcons.VAlignMid, label: p.align },
    bottom: { icon: ObjectIcons.VAlignBot, label: p.bottom_align, run: FnWrapper.alignBottom },
    center: { icon: ObjectIcons.HAlignMid, label: p.center_align, run: FnWrapper.alignCenter },
    copy: { icon: Icons.Copy, label: m.copy, run: () => editor.copySelected(), shortcut: shortcut('copy') },
    cut: { icon: Icons.Cut, label: m.cut, run: () => editor.cutSelected(), shortcut: shortcut('cut') },
    delete: { icon: Icons.Trash, label: m.delete, run: () => editor.deleteSelected(), shortcut: shortcut('delete') },
    distribute: { icon: ObjectIcons.VDist, label: p.distribute },
    file: { icon: Icons.FileMenu, label: m.file },
    group: {
      icon: ObjectIcons.Group,
      label: p.group,
      run: () => groupSelectedElements(),
      shortcut: shortcut('group'),
    },
    hflip: { icon: DimensionIcons.HFlip, label: p.hflip, run: () => flipSelectedElements(-1, 1) },
    home: { icon: Icons.Home, label: lang.topbar.welcome_page, run: showWelcomePage },
    horizontal: { icon: ObjectIcons.HDist, label: p.hdist, run: () => distributeSelectedElements('x') },
    import: { icon: Icons.Import, label: m.import, run: FnWrapper.importArtwork, shortcut: shortcut('import') },
    left: { icon: ObjectIcons.HAlignLeft, label: p.left_align, run: FnWrapper.alignLeft },
    middle: { icon: ObjectIcons.VAlignMid, label: p.middle_align, run: FnWrapper.alignMiddle },
    more: { icon: Icons.More, label: t.more },
    open: { icon: Icons.Open, label: m.open, run: FnWrapper.importImage, shortcut: shortcut('open') },
    paste: { icon: Icons.Paste, label: m.paste, run: () => pasteWithDefaultPosition(), shortcut: shortcut('paste') },
    redo: {
      icon: Icons.Redo,
      label: m.redo,
      run: () => historyUtils.redo({ checkShortCutsScope: false }),
      shortcut: shortcut('redo'),
    },
    right: { icon: ObjectIcons.HAlignRight, label: p.right_align, run: FnWrapper.alignRight },
    sameHeight: {
      hint: t.same_height_hint,
      icon: ObjectIcons.SameHeight,
      label: t.same_height,
      run: () => canvas.makeSameSize('height'),
    },
    sameWidth: {
      hint: t.same_width_hint,
      icon: ObjectIcons.SameWidth,
      label: t.same_width,
      run: () => canvas.makeSameSize('width'),
    },
    save: {
      icon: Icons.Save,
      label: web ? (cloud ? t.save_cloud : t.download) : m.save_scene,
      run: saveFile,
      shortcut: shortcut('save_scene'),
    },
    top: { icon: ObjectIcons.VAlignTop, label: p.top_align, run: FnWrapper.alignTop },
    undo: {
      icon: Icons.Undo,
      label: m.undo,
      run: () => historyUtils.undo({ checkShortCutsScope: false }),
      shortcut: shortcut('undo'),
    },
    ungroup: {
      icon: ObjectIcons.Ungroup,
      label: p.ungroup,
      run: () => ungroupSelectedElement(),
      shortcut: shortcut('ungroup'),
    },
    vertical: { icon: ObjectIcons.VDist, label: p.vdist, run: () => distributeSelectedElements('y') },
    vflip: { icon: DimensionIcons.VFlip, label: p.vflip, run: () => flipSelectedElements(1, -1) },
  };
}
