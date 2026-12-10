import { useLayoutEffect, useState } from 'react';

const viewport = () => ({
  height: window.visualViewport?.height ?? window.innerHeight,
  width: window.visualViewport?.width ?? window.innerWidth,
});

export default function useImageDialogSize(imageWidth: number, imageHeight: number) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [controls, setControls] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState(() => ({
    ...viewport(),
    controlsHeight: 0,
    hostHeight: 0,
    hostWidth: 0,
  }));

  useLayoutEffect(() => {
    let frame = 0;

    const measure = () => {
      frame = 0;

      const next = {
        ...viewport(),
        controlsHeight: controls?.offsetHeight ?? 0,
        hostHeight: host?.clientHeight ?? 0,
        hostWidth: host?.clientWidth ?? 0,
      };

      setSize((prev) =>
        prev.width === next.width &&
        prev.height === next.height &&
        prev.hostWidth === next.hostWidth &&
        prev.hostHeight === next.hostHeight &&
        prev.controlsHeight === next.controlsHeight
          ? prev
          : next,
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    const body = host?.closest('.ant-modal-body');

    if (host) observer?.observe(host);

    if (controls) observer?.observe(controls);

    if (body) observer?.observe(body);

    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    measure();

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
    };
  }, [host, controls]);

  const phone = size.width <= 600;
  const height = phone ? size.height - 16 : Math.min(900, size.height - 32);
  const ratio = imageHeight > 0 ? imageWidth / imageHeight : 0;
  const preferredWidth = Math.round(Math.max(0, height - 248) * ratio) + 48;
  const width = phone ? size.width - 16 : Math.min(1200, size.width - 32, Math.max(520, preferredWidth));

  return { ...size, height, phone, setControls, setHost, width };
}
