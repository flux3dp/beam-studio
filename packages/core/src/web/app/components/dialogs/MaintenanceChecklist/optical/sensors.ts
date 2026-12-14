/**
 * Cover sensors of an NX-family machine. `true` means open. `remote` is
 * reported as read and is informational only, see `anyCoverOpen`.
 *
 * Framed mode: `player get_i2c_sensor_report` answers `ok {json}` with
 * d0 lid, d1 bottom cover, d2 back cover, d3 remote interlock (1 = open).
 * Raw mode: `M136P179` prints
 * `Interlock: 0, Bottom cover: 0, Back cover: 0, Remote interlock: 0`.
 * Sources: BeamOS_NX_backend command_task.py (BM2/release-v6.1.5) and
 * Ador_STM32F4_grblHAL flux/flux_custom_cmd.c.
 */

export type Covers = { back: boolean; bottom: boolean; lid: boolean; remote: boolean };

/** The complete reply was consumed, so another read on this connection is safe. */
export class IncompleteCoverReportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IncompleteCoverReportError';
  }
}

/** The machine answered, but without the back cover reading this feature needs. */
export class UnsupportedSensorsError extends IncompleteCoverReportError {
  constructor() {
    super('This machine firmware does not report the back cover. Update the machine firmware.');
    this.name = 'UnsupportedSensorsError';
  }
}

const flag = (value: unknown, name: string) => {
  if (value === 0 || value === 1) return value === 1;

  throw new IncompleteCoverReportError(`Invalid sensor report: ${name}.`);
};

/** Parse the JSON of `player get_i2c_sensor_report` (without the leading `ok`). */
export function parseSensorReport(json: string): Covers {
  let report: unknown;

  try {
    report = JSON.parse(json);
  } catch {
    throw new IncompleteCoverReportError('Invalid sensor report.');
  }

  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    throw new IncompleteCoverReportError('Invalid sensor report.');
  }

  const r = report as Record<string, unknown>;
  const lid = flag(r.d0, 'd0'),
    bottom = flag(r.d1, 'd1');

  if (!('d2' in r)) throw new UnsupportedSensorsError();

  return {
    back: flag(r.d2, 'd2'),
    bottom,
    lid,
    // Firmware without a remote interlock input leaves d3 out.
    remote: 'd3' in r ? flag(r.d3, 'd3') : false,
  };
}

/** Retry only a completed report with missing/invalid data. Transport errors propagate. */
export async function readFramedCovers(read: () => Promise<string>): Promise<Covers> {
  try {
    return parseSensorReport(await read());
  } catch (e) {
    if (!(e instanceof IncompleteCoverReportError)) throw e;

    return parseSensorReport(await read());
  }
}

export const RAW_COVERS_COMMAND = 'M136P179';
export const RAW_COVERS_PATTERN =
  /^Interlock:\s*([01])\s*,\s*Bottom cover:\s*([01])\s*,\s*Back cover:\s*([01])\s*,\s*Remote interlock:\s*([01])\s*$/i;

/** Parse the line `M136P179` prints in raw mode. */
export function parseRawCovers(line: string): Covers {
  const m = RAW_COVERS_PATTERN.exec(line);

  if (!m) throw new IncompleteCoverReportError('Invalid cover report.');

  return { back: m[3] === '1', bottom: m[2] === '1', lid: m[1] === '1', remote: m[4] === '1' };
}

/**
 * The three covers a pulse needs closed. The remote interlock input is left
 * out: a beamo II without that accessory reports it open (d3 = 1) while fully
 * closed and working (observed on firmware 6.5.4), and the panel does not
 * gate on it either.
 */
export const anyCoverOpen = (c: Covers) => c.lid || c.bottom || c.back;
