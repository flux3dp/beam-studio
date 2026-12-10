const mockGetAllTabs = jest.fn();

jest.mock('@core/app/actions/tabController', () => ({ getAllTabs: () => mockGetAllTabs() }));

const mockSetFileInAnotherTab = jest.fn();

jest.mock('@core/helpers/fileImportHelper', () => ({
  setFileInAnotherTab: (...args: unknown[]) => mockSetFileInAnotherTab(...args),
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import { TabConstants } from '@core/app/constants/ipcEvents';

import { launchTemplate, takeTemplateLaunchFromLocation } from './launch';
import type { TemplateLaunchRequest } from './types';

const exampleRequest: TemplateLaunchRequest = {
  exampleKey: 'IMPORT_EXAMPLE',
  kind: 'machine-example',
  workarea: 'fbm1',
};
const templateRequest: TemplateLaunchRequest = {
  id: 'gift-tag',
  kind: 'template',
  revision: 3,
  variantId: 'beambox-2',
};

describe('launchTemplate', () => {
  const mockOpen = jest.fn();
  // each test starts well after the previous launch, so the double-activation guard is not in the way
  let now = 0;
  const originalOpen = window.open;

  beforeEach(() => {
    jest.clearAllMocks();
    now += 60_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    window.open = mockOpen;
    mockOpen.mockReturnValue({ opener: window });
    mockGetAllTabs.mockReturnValue([{ id: 1 }]);
  });

  afterAll(() => {
    window.open = originalOpen;
    jest.restoreAllMocks();
  });

  test('web, from the editor: opens a new browser tab on the editor address with the request', () => {
    mockIsWeb.mockReturnValue(true);

    expect(launchTemplate(exampleRequest, { newTab: true })).toBe('opened');
    expect(mockOpen).toHaveBeenCalledWith(
      'http://localhost/#/studio/beambox?template-example=IMPORT_EXAMPLE&template-workarea=fbm1',
      '_blank',
    );
    expect(mockOpen.mock.results[0].value.opener).toBeNull();
    expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
  });

  test('web, from the editor: a refused tab is reported and nothing else happens', () => {
    mockIsWeb.mockReturnValue(true);
    mockOpen.mockReturnValue(null);

    expect(launchTemplate(exampleRequest, { newTab: true })).toBe('blocked');
    expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
    // not counted as a launch: trying again right away is allowed
    mockOpen.mockReturnValue({});
    expect(launchTemplate(exampleRequest, { newTab: true })).toBe('opened');
  });

  test('a double activation opens one project', () => {
    mockIsWeb.mockReturnValue(true);

    expect(launchTemplate(templateRequest, { newTab: true })).toBe('opened');
    now += 200;
    expect(launchTemplate(templateRequest, { newTab: true })).toBe('busy');
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenCalledWith(
      'http://localhost/#/studio/beambox?template-id=gift-tag&template-revision=3&template-variant=beambox-2',
      '_blank',
    );
  });

  test('web, from Welcome: hands the request to the editor in the same browser tab', () => {
    mockIsWeb.mockReturnValue(true);

    expect(launchTemplate(exampleRequest, { newTab: false })).toBe('opened');
    expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({ request: exampleRequest, type: 'template' });
    expect(mockOpen).not.toHaveBeenCalled();
  });

  test('desktop: hands the request to a new tab', () => {
    mockIsWeb.mockReturnValue(false);

    expect(launchTemplate(exampleRequest, { newTab: true })).toBe('opened');
    expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({ request: exampleRequest, type: 'template' });
    expect(mockOpen).not.toHaveBeenCalled();
  });

  test('desktop: at the tab limit, says so instead of opening', () => {
    mockIsWeb.mockReturnValue(false);
    mockGetAllTabs.mockReturnValue(Array.from({ length: TabConstants.maxTab }, (_, id) => ({ id })));

    expect(launchTemplate(exampleRequest, { newTab: true })).toBe('tab-limit');
    expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
  });
});

describe('takeTemplateLaunchFromLocation', () => {
  afterEach(() => {
    window.location.hash = '';
  });

  test('takes the request once and leaves the plain editor address', () => {
    window.location.hash = '#/studio/beambox?template-example=IMPORT_EXAMPLE&template-workarea=fbm1';

    expect(takeTemplateLaunchFromLocation()).toEqual({ request: exampleRequest, type: 'template' });
    expect(window.location.hash).toBe('#/studio/beambox');
    // Reload or a second editor start finds nothing to open
    expect(takeTemplateLaunchFromLocation()).toBeUndefined();
  });

  test('reads an authored template request', () => {
    window.location.hash = '#/studio/beambox?template-id=gift-tag&template-revision=3&template-variant=beambox-2';

    expect(takeTemplateLaunchFromLocation()).toEqual({ request: templateRequest, type: 'template' });
  });

  test('a malformed request still arrives, as nothing to open', () => {
    window.location.hash = '#/studio/beambox?template-id=gift-tag';

    expect(takeTemplateLaunchFromLocation()).toEqual({ request: null, type: 'template' });
    expect(window.location.hash).toBe('#/studio/beambox');
  });

  test('leaves other addresses alone', () => {
    window.location.hash = '#/studio/beambox';
    expect(takeTemplateLaunchFromLocation()).toBeUndefined();

    window.location.hash = '#/studio/welcome?template-id=gift-tag';
    expect(takeTemplateLaunchFromLocation()).toBeUndefined();
    expect(window.location.hash).toBe('#/studio/welcome?template-id=gift-tag');
  });
});
