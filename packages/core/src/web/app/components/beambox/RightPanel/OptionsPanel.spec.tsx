import React from 'react';

import { render, screen } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';

jest.mock('@core/helpers/variableText', () => ({
  isVariableTextSupported: () => true,
}));

jest.mock('./OptionsBlocks/DashOptions', () => 'dummy-dash-options');
jest.mock('./OptionsBlocks/ImageOptions', () => 'dummy-image-options');
jest.mock('./OptionsBlocks/InFillBlock', () => 'dummy-infill-block');
jest.mock('./OptionsBlocks/RectOptions', () => 'dummy-rect-options');
jest.mock('./OptionsBlocks/TextOptions', () => 'dummy-text-options');
jest.mock('./OptionsBlocks/PolygonOptions', () => 'dummy-polygon-options');
jest.mock('./OptionsBlocks/useThreeDSourceOptions', () => (elem: null | SVGElement) => {
  if (!elem?.hasAttribute('data-stl-source')) return { sourceElem: null };

  const sourceElem = document.createElementNS(
    'http://www.w3.org/2000/svg',
    elem.getAttribute('data-source-tag') || 'rect',
  );

  return { sourceElem };
});
jest.mock('./OptionsBlocks/ThreeDOptions', () => 'dummy-three-d-options');
jest.mock('./OptionsBlocks/MultiColorOptions', () => 'dummy-multi-color-options');
jest.mock('./OptionsBlocks/VariableTextBlock', () => 'dummy-variable-text-block');
jest.mock('./OptionsBlocks/SymbolVtOffsetBlock', () => ({ parts }: any) => (
  <div data-testid="symbol-vt-offset">parts:{parts.map((part: Element) => part.id).join(',')}</div>
));

const mockHasOffsetVariableText = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/vtOffset', () => ({
  hasOffsetVariableText: (...args: any[]) => mockHasOffsetVariableText(...args),
}));
jest.mock('./ColorPanel', () => 'dummy-color-panel');
jest.mock('./ObjectPanelItem');

const mockIsElemFillable = jest.fn();
// the shared mock answers every key with a truthy value, so every layer looks full colour
const mockGetData = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (...args) => mockGetData(...args),
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) => callback({ Canvas: { isElemFillable: (...args) => mockIsElemFillable(...args) } }),
}));

const mockGetAttribute = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: () => ({
    elem: {
      getAttribute: () => mockGetAttribute(),
    },
  }),
}));

const getElem = (id: string) => document.getElementById(id) as unknown as SVGElement;

import OptionsPanel from './OptionsPanel';

describe('should render correctly', () => {
  beforeEach(() => {
    mockGetAttribute.mockReturnValue(null);
    mockIsElemFillable.mockReturnValue(true);
    mockGetData.mockReturnValue('configName');
  });

  test('an imported polygon without construction data has no side-count control', () => {
    document.body.innerHTML = '<svg><polygon id="triangle" points="0,0 30,20 10,20"/></svg>';

    const { container } = render(<OptionsPanel elem={getElem('triangle')} />);

    expect(container.querySelector('dummy-polygon-options')).not.toBeInTheDocument();
  });

  test('a rect shows the Options heading', () => {
    document.body.innerHTML = '<rect id="rect" />';

    render(<OptionsPanel elem={getElem('rect')} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Options' })).toBeInTheDocument();
  });

  test.each([
    ['line', '<line id="elem" />'],
    ['open path', '<path id="elem" d="M0 0 L10 10" />'],
  ])('a %s shows dash options without infill', (_, html) => {
    // not a full-colour layer, so the infill block is what would be shown
    mockGetData.mockReturnValue(false);
    mockIsElemFillable.mockReturnValue(false);
    document.body.innerHTML = html;

    const { container } = render(<OptionsPanel elem={getElem('elem')} />);

    expect(screen.getByRole('heading')).toBeInTheDocument();
    expect(container.querySelector('dummy-dash-options')).toBeInTheDocument();
    expect(container.querySelector('dummy-infill-block')).not.toBeInTheDocument();
  });

  test('rect', () => {
    document.body.innerHTML = '<rect id="rect" />';

    const { container } = render(<OptionsPanel elem={getElem('rect')} />);

    expect(container).toMatchSnapshot();
  });

  test('text', () => {
    document.body.innerHTML = '<text id="text" />';

    const { container } = render(<OptionsPanel elem={getElem('text')} />);

    expect(container).toMatchSnapshot();
  });

  test('image', () => {
    document.body.innerHTML = '<image id="image" />';

    const { container } = render(<OptionsPanel elem={getElem('image')} />);

    expect(container).toMatchSnapshot();
  });

  test('3D photo keeps bitmap options', () => {
    document.body.innerHTML = '<image id="image" data-stl-photo="1" />';

    const { container } = render(<OptionsPanel elem={getElem('image')} />);

    expect(container.querySelector('dummy-image-options')).toBeInTheDocument();
    expect(container.querySelector('dummy-three-d-options')).toBeInTheDocument();
    expect(container.querySelector('dummy-infill-block')).not.toBeInTheDocument();
  });

  test('a photo turned into 3D shows its own options, not the bitmap ones', () => {
    document.body.innerHTML = '<image id="image" data-stl-photo="1" data-stl-point-cloud="1" data-stl-depth="1" />';

    const { container } = render(<OptionsPanel elem={getElem('image')} />);

    expect(container.querySelector('dummy-three-d-options')).toBeInTheDocument();
    expect(container.querySelector('dummy-image-options')).not.toBeInTheDocument();
  });

  test('generated photo point cloud has no option controls', () => {
    document.body.innerHTML = '<image id="image" data-stl-photo="1" data-stl-point-cloud="1" />';

    const { container } = render(<OptionsPanel elem={getElem('image')} />);

    expect(container.querySelector('.panel')).not.toBeInTheDocument();
    expect(container.querySelector('dummy-image-options')).not.toBeInTheDocument();
    expect(container.querySelector('dummy-three-d-options')).not.toBeInTheDocument();
  });

  // how a 3D object is engraved, solid included, is set on its layer: no infill, no 3D options
  test('pure STL has no object options', () => {
    document.body.innerHTML = '<rect id="stl" data-stl="1" />';

    const { container } = render(<OptionsPanel elem={getElem('stl')} />);

    expect(container.querySelector('dummy-infill-block')).not.toBeInTheDocument();
    expect(container.querySelector('dummy-three-d-options')).not.toBeInTheDocument();
    expect(container.querySelector('dummy-rect-options')).not.toBeInTheDocument();
  });

  test('extruded 2D source keeps its source options without infill', () => {
    document.body.innerHTML = '<rect id="stl" data-stl="1" data-stl-source="source" />';

    const { container } = render(<OptionsPanel elem={getElem('stl')} />);

    expect(container.querySelector('dummy-rect-options')).toBeInTheDocument();
    expect(container.querySelector('dummy-infill-block')).not.toBeInTheDocument();
    expect(container.querySelector('dummy-three-d-options')).not.toBeInTheDocument();
  });

  test('extruded text follows the original text match branch', () => {
    document.body.innerHTML = '<rect id="stl" data-stl="1" data-stl-source="source" data-source-tag="text" />';

    const { container } = render(<OptionsPanel elem={getElem('stl')} />);

    expect(container.querySelector('dummy-text-options')).toBeInTheDocument();
    expect(container.querySelector('dummy-infill-block')).not.toBeInTheDocument();
  });

  describe('polygon', () => {
    test('desktop version', () => {
      document.body.innerHTML = '<polygon id="polygon" sides="5" cx="0" cy="20" />';

      const { container } = render(<OptionsPanel elem={getElem('polygon')} />);

      expect(container).toMatchSnapshot();
    });

    test('web version', () => {
      window.FLUX.version = 'web';
      document.body.innerHTML = '<polygon id="polygon" sides="5" cx="0" cy="20" />';

      const { container } = render(<OptionsPanel elem={getElem('polygon')} />);

      expect(container).toMatchSnapshot();
    });
  });

  describe('use', () => {
    test('with variable data', () => {
      document.body.innerHTML = '<use id="use" data-props="{}" />';

      const { container } = render(<OptionsPanel elem={getElem('use')} />);

      expect(container).toMatchSnapshot();
    });

    test('without variable data', () => {
      document.body.innerHTML = '<use id="use" />';

      const { container } = render(<OptionsPanel elem={getElem('use')} />);

      expect(container).toMatchSnapshot();
    });
  });

  test('others', () => {
    document.body.innerHTML = '<xxx id="xxx" />';

    const { container } = render(<OptionsPanel elem={getElem('xxx')} />);

    expect(container).toMatchSnapshot();
  });

  test('no element', () => {
    const { container } = render(<OptionsPanel elem={null} />);

    expect(container).toMatchSnapshot();
  });

  test('rect in full color layer', () => {
    mockGetAttribute.mockReturnValue('1');
    document.body.innerHTML = '<rect id="rect" />';

    const { container } = render(<OptionsPanel elem={getElem('rect')} />);

    expect(container).toMatchSnapshot();
  });
});

describe('should render correctly in mobile', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: true });
    mockIsElemFillable.mockReturnValue(true);
    mockGetData.mockReturnValue('configName');
  });

  test('rect', () => {
    document.body.innerHTML = '<rect id="rect" />';

    const { container } = render(<OptionsPanel elem={getElem('rect')} />);

    expect(container).toMatchSnapshot();
  });

  test('text', () => {
    document.body.innerHTML = '<text id="text" />';

    const { container } = render(<OptionsPanel elem={getElem('text')} />);

    expect(container).toMatchSnapshot();
  });

  test('image', () => {
    document.body.innerHTML = '<image id="image" />';

    const { container } = render(<OptionsPanel elem={getElem('image')} />);

    expect(container).toMatchSnapshot();
  });

  describe('polygon', () => {
    test('desktop version', () => {
      document.body.innerHTML = '<polygon id="polygon" sides="5" cx="0" cy="20" />';

      const { container } = render(<OptionsPanel elem={getElem('polygon')} />);

      expect(container).toMatchSnapshot();
    });

    test('web version', () => {
      window.FLUX.version = 'web';
      document.body.innerHTML = '<polygon id="polygon" sides="5" cx="0" cy="20" />';

      const { container } = render(<OptionsPanel elem={getElem('polygon')} />);

      expect(container).toMatchSnapshot();
    });
  });

  test('others', () => {
    document.body.innerHTML = '<xxx id="xxx" />';

    const { container } = render(<OptionsPanel elem={getElem('xxx')} />);

    expect(container).toMatchSnapshot();
  });

  test('no element', () => {
    const { container } = render(<OptionsPanel elem={null} />);

    expect(container).toMatchSnapshot();
  });
});

describe('symbol instance', () => {
  beforeEach(() => {
    mockGetAttribute.mockReturnValue(null);
    document.body.innerHTML = `
      <svg id="svg_defs"><defs><symbol data-symbol-def="def-a"><g data-symbol-layer="Cut" /></symbol></defs></svg>
      <svg><g id="inst" data-symbol-instance="i1" data-symbol-ref="def-a"><rect /></g></svg>`;
  });

  test('shows its own variable text offset when the definition has variable text', () => {
    mockHasOffsetVariableText.mockReturnValue(true);

    const { getByTestId } = render(<OptionsPanel elem={getElem('inst')} />);

    expect(getByTestId('symbol-vt-offset')).toHaveTextContent('parts:inst');
  });

  test('shows nothing otherwise: the content is edited through the definition', () => {
    mockHasOffsetVariableText.mockReturnValue(false);

    const { container, queryByTestId } = render(<OptionsPanel elem={getElem('inst')} />);

    expect(queryByTestId('symbol-vt-offset')).toBeNull();
    expect(container.querySelector('dummy-infill-block, dummy-multi-color-options')).toBeNull();
  });
});
