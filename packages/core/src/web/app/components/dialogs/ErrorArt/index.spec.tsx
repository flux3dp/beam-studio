import { render } from '@testing-library/react';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import en from '@core/app/lang/en';
import { catalog, identifyIssues, type Issue } from '@core/helpers/error/supportMessages';

import { renderErrorArt } from './index';

describe('Error illustrations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('covers every catalog entry and the codes from dynamic messages with native, animated SVGs', () => {
    const messages = [...Object.values(catalog(en)), ...[809, 815, 816, 829, 916].map((n) => `#${n} Details`)];
    const issues = messages.map((text) => identifyIssues(text, en)[0]);
    const { container } = render(
      <>
        {issues.map((issue, i) => (
          <div key={i}>{renderErrorArt(issue)}</div>
        ))}
      </>,
    );

    expect(container.querySelectorAll('svg[data-error-art]')).toHaveLength(issues.length);
    expect(container.querySelector('image, foreignObject, script')).toBeNull();
    for (const { code } of issues) {
      const graphic = container.querySelector(`svg[data-error-art="${code}"]`);

      expect(graphic).toHaveAttribute('viewBox', '0 0 112 112');
      expect(graphic).toHaveAttribute('aria-hidden', 'true');
      expect(graphic?.querySelector('[data-motion]')).toBeTruthy();
    }
  });

  it('distinguishes uncertain job outcomes and the model-specific homing axes', () => {
    const markup = (issue: Issue, model?: WorkAreaModel) => render(renderErrorArt(issue, model)).container.innerHTML;
    const jobs = (['start_rejected', 'start_unknown', 'upload_unconfirmed', 'unable_to_start'] as const).map((key) =>
      markup({ code: 830, key }),
    );

    expect(new Set(jobs).size).toBe(4);
    expect(markup({ code: 910 }, 'fbm2')).not.toEqual(markup({ code: 910 }, 'fbb2'));
  });
});
