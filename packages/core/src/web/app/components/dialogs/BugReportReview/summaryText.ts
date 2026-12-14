import { workareaConstants, type WorkAreaModel, workAreaSet } from '@core/app/constants/workarea-constants';
import type { Report } from '@core/helpers/bug-report/review';

const knownModel = (model: string): model is WorkAreaModel => workAreaSet.has(model as WorkAreaModel);

export const label = (model: string) => (knownModel(model) ? workareaConstants[model].label + ' · ' + model : model);

// Never copy free-form text from an untrusted report, even when it looks like a diagnostic field.
export function safeSummary(report: Report) {
  const { app, device, events, issues, jobProgress, legacy, model, preference } = report;
  const engines = new Set(
    events.map((event) => event.engine).filter((engine) => ['fluxghost', 'swiftray', 'wasm'].includes(engine)),
  );

  return [
    'Beam Studio · ' + (legacy ? 'legacy TXT' : 'v2'),
    /^v?\d{1,3}\.\d{1,3}\.\d{1,5}$/.test(app.version) && 'Version ' + app.version,
    device?.model && knownModel(device.model) && 'Selected model ' + device.model,
    knownModel(model) && 'Configured model ' + model,
    ['fluxghost', 'swiftray'].includes(preference) && 'Path preference ' + preference,
    engines.size && 'Recorded engines ' + [...engines].join(', '),
    events.length && 'Failed operations ' + events.filter(({ status }) => status === 'failed').length,
    jobProgress && 'Job ' + jobProgress.status,
    ...(jobProgress?.samples.map(({ at, percent, source, status }) =>
      [
        Math.round((at - jobProgress.acceptedAt) / 1000) + 's',
        source,
        status,
        percent === undefined ? '—' : percent + '%',
      ].join(' '),
    ) ?? []),
    'Exceptions found ' + issues.reduce((sum, issue) => sum + issue.count, 0),
  ]
    .filter(Boolean)
    .join('\n');
}
