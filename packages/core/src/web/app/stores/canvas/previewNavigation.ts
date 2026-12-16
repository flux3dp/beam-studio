// Native preview temporarily outlines text and replaces symbols on the live SVG.
// Abort immediately, but let the exporter unwind before the editor or another
// preview can read it. Local estimates work on a copy and never take this hold.
interface PendingScene {
  cancel: () => void;
  navigate?: () => void;
}

let scene: PendingScene | undefined;

export const isPreparingPreviewScene = () => Boolean(scene);

export function holdPreviewScene(cancel: () => void) {
  const active: PendingScene = { cancel };

  scene = active;

  return (stillMounted: boolean) => {
    if (scene !== active) return;

    scene = undefined;

    if (stillMounted) active.navigate?.();
  };
}

export function leavePaths(navigate: () => void) {
  if (!scene) {
    navigate();

    return;
  }

  if (scene.navigate) return;

  scene.navigate = navigate;
  scene.cancel();
}
