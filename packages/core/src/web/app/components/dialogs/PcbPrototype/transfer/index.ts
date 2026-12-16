import { dpmm } from '@core/app/actions/beambox/constant';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { isPromarkWorkareaCompatible, LaserType } from '@core/app/constants/promark-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { isCanvasSwitchLocked, withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';
import { checkFpm1, checkFpm1UV } from '@core/helpers/checkFeature';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getPromarkInfo } from '@core/helpers/device/promark/promark-info';
import { getActiveLang } from '@core/helpers/i18n';
import { createLayer } from '@core/helpers/layer/layer-helper';
import { getSVGCanvas, peekSVGCanvas } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { Machine } from '../project';
import type { Bounds, Polygon, Side } from '../types';

const t = (en: string, tw: string) => (getActiveLang().startsWith('zh') ? tw : en);

export function getTransferBlock(machine: Machine, lens: number): string | undefined {
  const doc = useDocumentStore.getState();

  if (!checkFpm1() || doc.workarea !== 'fpm1') {
    return t('Open a Promark document in Beam Studio Desktop.', '請用 Beam Studio 桌面版開啟 Promark 文件。');
  }

  const { mode, mouseMode } = useCanvasStore.getState();

  if (doc.rotary_mode || doc['inner-engraving']) {
    return t('Turn off rotary and inner engraving for a flat PCB.', '請關閉旋轉軸及內雕，切換到平面加工。');
  }

  if (
    mode !== CanvasMode.Draw ||
    mouseMode !== 'select' ||
    isCanvasSwitchLocked() ||
    !peekSVGCanvas()?.getContentElem?.()?.isConnected
  ) {
    return t('Return to the 2D editor and choose the selection tool.', '請回到 2D 編輯器並使用選取工具。');
  }

  if (machine === 'UV' && !checkFpm1UV()) {
    return t('Promark UV is unavailable in this editor.', '此編輯器尚未支援 Promark UV。');
  }

  // The export backend groups Desktop with MOPA. Here the source must match explicitly.
  const { laserType } = getPromarkInfo();

  if ((machine !== 'UV' && machine !== 'MOPA') || laserType !== LaserType[machine]) {
    return t('Match the laser source in Document Settings to this PCB.', '請在文件設定選擇與電路板相同的雷射光源。');
  }

  const { height, width } = getWorkarea(doc.workarea);
  const { maxX, maxY, minX, minY } = workareaManager.boundary;

  if (
    !isPromarkWorkareaCompatible(laserType, lens) ||
    width !== lens ||
    height !== lens ||
    minX !== 0 ||
    minY !== 0 ||
    maxX !== lens * dpmm ||
    maxY !== lens * dpmm
  ) {
    return t('Match the lens field in Document Settings to this PCB.', '請在文件設定選擇與電路板相同的工作範圍。');
  }

  return undefined;
}

// Registration and the physical flip have already been applied. Anchor the shared board
// frame to the bed center, even for a pass that occupies only a corner of that frame.
function removalPath(polygons: Polygon[], bounds: Bounds, lens: number): string {
  const invalid = () => new Error(t('Invalid removal geometry.', '移除區幾何資料無效。'));
  const outside = () =>
    new Error(t('The board or removal extends outside the lens field.', '板框或移除區超出工作範圍。'));
  const { height, width, x, y } = bounds;

  if (![width, height, x, y].every(Number.isFinite) || width <= 0 || height <= 0 || !polygons.length) throw invalid();

  if (width > lens || height > lens) throw outside();

  const coordinate = (mm: number) => {
    const scene = Math.round(mm * dpmm * 1e6) / 1e6;

    if (!Number.isFinite(scene)) throw invalid();

    if (scene < 0 || scene > lens * dpmm) throw outside();

    return scene;
  };

  return polygons
    .map((contour) => {
      if (contour.length < 3) throw invalid();

      const vertices = contour.map((point) => {
        if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) throw invalid();

        return {
          x: coordinate((lens - width) / 2 + (point.x - x)),
          y: coordinate((lens + height) / 2 - (point.y - y)),
        };
      });
      const origin = vertices[0];
      let area = 0;

      for (let i = 2; i < vertices.length; i++) {
        const a = vertices[i - 1];
        const b = vertices[i];

        area += (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x);
      }

      if (!area) throw invalid();

      return 'M' + vertices.map((p) => p.x + ',' + p.y).join('L') + 'Z';
    })
    .join('');
}

export async function transferToCanvas(
  polygons: Polygon[],
  bounds: Bounds,
  side: Side,
  machine: Machine,
  lens: number,
): Promise<void> {
  const reason = getTransferBlock(machine, lens);

  if (reason) throw new Error(reason);

  if (side !== 'top' && side !== 'bottom') throw new Error(t('Invalid PCB side.', '板面無效。'));

  const d = removalPath(polygons, bounds, lens);
  const title =
    side === 'top' ? t('PCB · Top removal', 'PCB · 頂層移除區') : t('PCB · Bottom removal', 'PCB · 底層移除區');

  await withCanvasLocked(() => {
    const canvas: ISVGCanvas = getSVGCanvas();
    const batch = new history.BatchCommand(title);
    const selected = [...selectionManager.getSelectedElements()];
    const group = selected.length === 1 && selectionManager.isTempGroup(selected[0]) ? selected[0] : null;
    const previous = group ? (Array.from(group.children) as SVGElement[]) : selected;
    const layers = [...layerManager.getSelectedLayers()];
    const current = layerManager.getCurrentLayerName();

    try {
      const { layer, name } = createLayer(title, { hexCode: '#d95039', parentCmd: batch });

      layerManager.setSelectedLayers([name]);

      // As in Print and Cut, insert the aligned vector directly. Generator auto-placement
      // would move it, and splitting the contours would fill pads and internal cutouts.
      const path = canvas.addSvgElementFromJson<SVGPathElement>({
        attr: { d, fill: '#000', 'fill-opacity': '1', 'fill-rule': 'evenodd', id: canvas.getNextId(), stroke: 'none' },
        curStyles: false,
        element: 'path',
      });

      batch.addSubCommand(new history.InsertElementCommand(path));

      if (path.parentNode !== layer) throw new Error(t('PCB layer is unavailable.', '無法建立電路板圖層。'));

      updateElementColor(path);
      selectionManager.selectOnly([path], true);
      undoManager.addCommandToHistory(batch);
    } catch (error) {
      selectionManager.clearSelection();
      batch.unapply();
      layerManager.resync();
      layerManager.setSelectedLayers(layers, current);

      if (previous.length) selectionManager.selectOnly(previous, true);

      if (group) selectionManager.tempGroupSelectedElements();

      throw error;
    }
  });
}
