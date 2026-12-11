/**
 * Show a canvas from code the editor itself imports, such as a generator's notice: canvasManager is
 * loaded on use, because its editing helpers reach the editor and so would import their caller back
 * while the app starts.
 * @returns whether that canvas shows now (false while an output holds the active one)
 */
export const showCanvasLater = async (canvasId: string): Promise<boolean> => {
  const { switchCanvas } = await import('./canvasManager');

  return switchCanvas(canvasId);
};

export default showCanvasLater;
