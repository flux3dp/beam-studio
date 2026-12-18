import macOSWindowSize from '@core/app/constants/macOS-Window-Size';
import { getOS } from '@core/helpers/getOS';
import os from '@core/implementations/os';

/** Assumes the CSS reference resolution, for use until the real screen has been measured. */
const DEFAULT_DPMM = 96 / 25.4;

let dpmmCache: number | undefined;

/** Synchronous density for zoom commands, using the same fallback as the percentage label. */
export const getScreenDpmm = (): number => dpmmCache ?? DEFAULT_DPMM;

const calculateDpmm = async (): Promise<number> => {
  try {
    const osName = getOS();

    if (osName === 'MacOS') {
      const res = await os.process.exec('/usr/sbin/system_profiler SPHardwareDataType | grep Identifier');

      if (!res.stderr) {
        const match = res.stdout.match(/Model Identifier: (.+\b)/);

        if (match) {
          const modelId = match[1] as keyof typeof macOSWindowSize;
          const monitorSize = macOSWindowSize[modelId];

          if (monitorSize) {
            const dpi = Math.hypot(window.screen.width, window.screen.height) / monitorSize;
            const dpmm = dpi / 25.4;

            return dpmm;
          }
        }
      }
    } else if (osName === 'Windows') {
      const res = await os.process.exec(
        'powershell "Get-WmiObject -Namespace root\\wmi -Class WmiMonitorBasicDisplayParams"',
      );

      if (!res.stderr) {
        const matchWidth = res.stdout.match(/MaxHorizontalImageSize[ ]*: (\d+)\b/);
        const matchHeight = res.stdout.match(/MaxVerticalImageSize[ ]*: (\d+)\b/);

        if (matchWidth && matchHeight) {
          const width = Number(matchWidth[1]);
          const height = Number(matchHeight[1]);

          if (!Number.isNaN(width) && !Number.isNaN(height)) {
            const dpmmW = window.screen.width / (width * 10);
            const dpmmH = window.screen.height / (height * 10);
            const avgDpmm = (dpmmW + dpmmH) / 2;

            return avgDpmm;
          }
        } else if (matchWidth) {
          const width = Number(matchWidth[1]);

          if (!Number.isNaN(width)) {
            const dpmm = window.screen.width / (width * 10);

            return dpmm;
          }
        } else if (matchHeight) {
          const height = Number(matchHeight[1]);

          if (!Number.isNaN(height)) {
            const dpmm = window.screen.height / (height * 10);

            return dpmm;
          }
        }
      }
    } else if (osName === 'Linux') {
      const res = await os.process.exec("xrandr | grep ' connected'");

      if (!res.stderr) {
        const matches = res.stdout.match(/\d+x\d+\+\d+\+\d+ \d+mm x \d+mm\b/g);

        if (matches && matches.length > 0) {
          for (let i = 0; i < matches.length; i += 1) {
            const match = matches[i].match(/(\d+)x(\d+)\+\d+\+\d+ (\d+)mm x (\d+)mm\b/);

            if (match) {
              const [, resW, resH, width, height] = match;

              if (
                Number(resW) === window.screen.width &&
                Number(resH) === window.screen.height &&
                width > 0 &&
                height > 0
              ) {
                const dpmm = (window.screen.width / width + window.screen.height / height) / 2;

                return dpmm;
              }
            }
          }
        }
      }
    }
  } catch (e) {
    console.error(e);
  }

  return DEFAULT_DPMM;
};

export const measureScreenDpmm = async (): Promise<number> => {
  if (dpmmCache) {
    return dpmmCache;
  }

  const measured = await calculateDpmm();

  dpmmCache = Number.isFinite(measured) && measured > 0 ? measured : DEFAULT_DPMM;

  return dpmmCache;
};
