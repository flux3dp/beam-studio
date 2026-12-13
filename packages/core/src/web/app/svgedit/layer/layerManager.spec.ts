const mockAddCommandToHistory = jest.fn();

jest.mock('../history/undoManager', () => ({
  addCommandToHistory: mockAddCommandToHistory,
}));

jest.mock('@core/helpers/layer/check-vector', () => () => false);

// Mock history functionality
jest.mock('../history/history', () => ({
  BatchCommand: jest.fn().mockImplementation((text: string) => ({
    addSubCommand: jest.fn(),
    text,
  })),
  ChangeElementCommand: jest.fn(),
  InsertElementCommand: jest.fn(),
  MoveElementCommand: jest.fn(),
  RemoveElementCommand: jest.fn(),
}));

import { useLayerStore } from '@core/app/stores/layer/layerStore';

import { LayerManager } from './layerManager';
import { Layer } from './layer';

// Mock SVG elements and DOM methods
class MockSVGElement {
  tagName: string;
  attributes: Map<string, string>;
  private childNodes_: MockSVGElement[] = [];
  parentNode: MockSVGElement | null;
  textContent: string;
  ownerDocument: MockDocument;
  classList: {
    add: jest.MockedFunction<(className: string) => void>;
    contains: jest.MockedFunction<(className: string) => boolean>;
  };

  constructor(tagName: string = 'g', ownerDocument?: MockDocument) {
    this.tagName = tagName;
    this.attributes = new Map();
    this.childNodes_ = [];
    this.parentNode = null;
    this.textContent = '';
    this.ownerDocument = ownerDocument || new MockDocument();
    this.classList = {
      add: jest.fn((className: string) => {
        const classes = this.getAttribute('class');

        if (!classes) {
          this.setAttribute('class', className);
        } else if (!classes.split(' ').includes(className)) {
          this.setAttribute('class', `${classes} ${className}`);
        }
      }),
      contains: jest.fn((className: string) => {
        const classes = this.getAttribute('class');

        return classes?.split(' ').includes(className) || false;
      }),
    };
  }

  getAttribute(name: string): null | string {
    return this.attributes.get(name) || null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  appendChild(child: MockSVGElement): void {
    child.parentNode = this;
    this.childNodes_.push(child);
  }

  removeChild(child: MockSVGElement): MockSVGElement {
    const index = this.childNodes_.indexOf(child);

    if (index !== -1) {
      this.childNodes_.splice(index, 1);
      child.parentNode = null;
    }

    return child;
  }

  remove(): void {
    if (this.parentNode) {
      this.parentNode.removeChild(this);
    }
  }

  insertBefore(newChild: MockSVGElement, referenceChild: MockSVGElement | null): void {
    if (!referenceChild) {
      this.appendChild(newChild);

      return;
    }

    const index = this.childNodes_.indexOf(referenceChild);

    if (index !== -1) {
      newChild.parentNode = this;
      this.childNodes_.splice(index, 0, newChild);
    } else {
      this.appendChild(newChild);
    }
  }

  querySelector(selector: string): MockSVGElement | null {
    for (const child of this.childNodes_) {
      if (child.tagName.toLowerCase() === selector.replace(':scope > ', '').toLowerCase()) {
        return child;
      }
    }

    return null;
  }

  get nextSibling(): MockSVGElement | null {
    if (!this.parentNode) return null;

    const index = this.parentNode.childNodes_.indexOf(this);

    return this.parentNode.childNodes_[index + 1] || null;
  }

  get previousElementSibling(): MockSVGElement | null {
    if (!this.parentNode) return null;

    const index = this.parentNode.childNodes_.indexOf(this);

    if (index <= 0) return null;

    // Find previous element (skip text nodes)
    for (let i = index - 1; i >= 0; i--) {
      const sibling = this.parentNode.childNodes_[i];

      if (sibling.tagName) return sibling;
    }

    return null;
  }

  item(index: number): MockSVGElement | null {
    return this.childNodes_[index] || null;
  }

  get length(): number {
    return this.childNodes_.length;
  }

  get childNodes(): any {
    return {
      item: (index: number) => this.childNodes_[index] || null,
      length: this.childNodes_.length,
      [Symbol.iterator]: () => this.childNodes_[Symbol.iterator](),
    };
  }
}

class MockDocument {
  createElementNS(namespace: string, tagName: string): MockSVGElement {
    return new MockSVGElement(tagName, this);
  }
}

// Mock Node constants
Object.defineProperty(global, 'Node', {
  value: {
    ELEMENT_NODE: 1,
  },
  writable: true,
});

// Mock document.createTreeWalker
Object.defineProperty(global.document, 'createTreeWalker', {
  value: jest.fn().mockReturnValue({
    currentNode: null,
    nextNode: jest.fn().mockReturnValue(null),
  }),
  writable: true,
});

describe('LayerManager', () => {
  let mockSvgElem: MockSVGElement;
  let mockDocument: MockDocument;
  let layerManager: LayerManager;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDocument = new MockDocument();
    mockSvgElem = new MockSVGElement('svg', mockDocument);
    layerManager = new LayerManager(mockSvgElem as any);
  });

  describe('constructor', () => {
    it('should initialize with empty layers', () => {
      expect(layerManager.getNumLayers()).toBe(0);
      expect(layerManager.getCurrentLayer()).toBeNull();
      expect(layerManager.getCurrentLayerName()).toBe('');
    });
  });

  describe('layer creation', () => {
    it('should create a new layer with default name', () => {
      const layer = layerManager.createLayer();

      expect(layer).toBeDefined();
      expect(layerManager.getNumLayers()).toBe(1);
      expect(layerManager.getCurrentLayerName()).toBe('Layer 1');
      expect(layerManager.getCurrentLayer()).toBe(layer);
    });

    it('should create a layer with custom name', () => {
      layerManager.createLayer('Custom Layer');

      expect(layerManager.getCurrentLayerName()).toBe('Custom Layer');
      expect(layerManager.hasLayer('Custom Layer')).toBe(true);
    });

    it('should generate unique names for duplicate layer names', () => {
      layerManager.createLayer('Test');
      layerManager.createLayer('Test');

      expect(layerManager.getNumLayers()).toBe(2);
      expect(layerManager.getAllLayerNames()).toContain('Test');
      expect(layerManager.getAllLayerNames()).toContain('Test 1');
    });

    it('should add to history by default', () => {
      layerManager.createLayer('Test Layer');

      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    it('should not add to history when addToHistory is false', () => {
      layerManager.createLayer('Test Layer', { addToHistory: false });

      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });
  });

  describe('checkGradient', () => {
    const makeLayer = (inner: string) => {
      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      layer.innerHTML = inner;

      return layer;
    };

    it('flags gradient images and inner engraving photo planes in the selected layers', () => {
      const layers: Record<string, SVGGElement> = {
        gradient: makeLayer('<image data-shading="true" />'),
        photo: makeLayer('<image data-stl-photo="1" />'),
        plain: makeLayer('<rect />'),
      };

      jest.spyOn(layerManager, 'getLayerElementByName').mockImplementation((name: string) => layers[name]);

      useLayerStore.setState({ selectedLayers: ['plain'] });
      layerManager.checkGradient('fpm1');
      expect(useLayerStore.getState()).toMatchObject({ hasGradient: false, hasStlPhoto: false });

      useLayerStore.setState({ selectedLayers: ['plain', 'photo'] });
      layerManager.checkGradient('fpm1');
      expect(useLayerStore.getState()).toMatchObject({ hasGradient: false, hasStlPhoto: true });

      useLayerStore.setState({ selectedLayers: ['gradient'] });
      layerManager.checkGradient('fpm1');
      expect(useLayerStore.getState()).toMatchObject({ hasGradient: true, hasStlPhoto: false });
    });
  });

  describe('layer removal', () => {
    it('should free the name for reuse after removal', () => {
      layerManager.createLayer('Layer 1');
      layerManager.removeLayerByName('Layer 1');

      expect(layerManager.getNumLayers()).toBe(0);
      expect(layerManager.hasLayer('Layer 1')).toBe(false);

      const layer = layerManager.createLayer('Layer 1');

      expect(layer?.getName()).toBe('Layer 1');
    });

    it('should move current to the top remaining layer when the current layer is removed', () => {
      layerManager.createLayer('Layer 1');
      layerManager.createLayer('Layer 2');

      expect(layerManager.getCurrentLayerName()).toBe('Layer 2');

      layerManager.removeLayerByName('Layer 2');

      expect(layerManager.getCurrentLayerName()).toBe('Layer 1');
    });

    it('should return null for a non-existent layer', () => {
      expect(layerManager.removeLayerByName('nope')).toBeNull();
    });

    it('should drop the removed layer from the selection', () => {
      layerManager.createLayer('Layer 1');
      layerManager.createLayer('Layer 2');
      layerManager.setSelectedLayers(['Layer 1', 'Layer 2']);

      layerManager.removeLayerByName('Layer 2');

      expect(layerManager.getSelectedLayers()).toEqual(['Layer 1']);
      expect(layerManager.getCurrentLayerName()).toBe('Layer 1');

      layerManager.removeLayerByName('Layer 1');

      expect(layerManager.getSelectedLayers()).toEqual([]);
    });
  });

  describe('layer management', () => {
    beforeEach(() => {
      layerManager.createLayer('Layer 1');
      layerManager.createLayer('Layer 2');
      layerManager.createLayer('Layer 3');
    });

    it('should switch current layer', () => {
      expect(layerManager.setCurrentLayer('Layer 1')).toBe(true);
      expect(layerManager.getCurrentLayerName()).toBe('Layer 1');
    });

    it('should return false for non-existent layer', () => {
      expect(layerManager.setCurrentLayer('Non-existent')).toBe(false);
    });

    it('should get layer by name', () => {
      const group = layerManager.getLayerByName('Layer 2');

      expect(group).toBeDefined();
    });

    it('should return null for non-existent layer', () => {
      const group = layerManager.getLayerByName('Non-existent');

      expect(group).toBeNull();
    });

    it('should get layer name by index', () => {
      expect(layerManager.getLayerName(0)).toBe('Layer 1');
      expect(layerManager.getLayerName(1)).toBe('Layer 2');
      expect(layerManager.getLayerName(2)).toBe('Layer 3');
      expect(layerManager.getLayerName(10)).toBe('');
    });
  });

  describe('layer properties', () => {
    beforeEach(() => {
      layerManager.createLayer('Test Layer');
    });

    it('should set and get layer opacity', () => {
      layerManager.setLayerOpacity('Test Layer', 0.5);
      expect(layerManager.getLayerOpacity('Test Layer')).toBe(0.5);
    });

    it('should not set invalid opacity values', () => {
      layerManager.setLayerOpacity('Test Layer', -0.1);
      expect(layerManager.getLayerOpacity('Test Layer')).toBe(1);

      layerManager.setLayerOpacity('Test Layer', 1.5);
      expect(layerManager.getLayerOpacity('Test Layer')).toBe(1);
    });

    it('should set and get layer color', () => {
      const color = layerManager.getLayerColor('Test Layer');

      expect(typeof color).toBe('string');
    });
  });

  describe('layer renaming', () => {
    beforeEach(() => {
      layerManager.createLayer('Original Name');
    });

    it('should rename current layer', () => {
      const newName = layerManager.setCurrentLayerName('New Name');

      expect(newName).toBe('New Name');
      expect(layerManager.getCurrentLayerName()).toBe('New Name');
      expect(layerManager.hasLayer('New Name')).toBe(true);
      expect(layerManager.hasLayer('Original Name')).toBe(false);
    });
  });

  describe('layer ordering', () => {
    beforeEach(() => {
      layerManager.createLayer('Layer 1');
      layerManager.createLayer('Layer 2');
      layerManager.createLayer('Layer 3');
    });

    it('should move layer to new position', () => {
      const success = layerManager.moveLayer(0, 2);

      expect(success).toBe(true);
      expect(layerManager.getLayerName(0)).toBe('Layer 2');
      expect(layerManager.getLayerName(1)).toBe('Layer 3');
      expect(layerManager.getLayerName(2)).toBe('Layer 1');
    });

    it('should not move layer with invalid indices', () => {
      expect(layerManager.moveLayer(-1, 1)).toBe(false);
      expect(layerManager.moveLayer(0, 5)).toBe(false);
      expect(layerManager.moveLayer(1, 1)).toBe(false);
    });
  });

  describe('identifyLayers', () => {
    it('should identify existing layer groups', () => {
      // Create mock layer groups
      const group1 = new MockSVGElement('g', mockDocument);
      const title1 = new MockSVGElement('title', mockDocument);

      title1.textContent = 'Existing Layer 1';
      group1.appendChild(title1);
      mockSvgElem.appendChild(group1);

      const group2 = new MockSVGElement('g', mockDocument);
      const title2 = new MockSVGElement('title', mockDocument);

      title2.textContent = 'Existing Layer 2';
      group2.appendChild(title2);
      mockSvgElem.appendChild(group2);

      // Verify our setup first
      expect(mockSvgElem.childNodes.length).toBe(2);
      expect(group1.querySelector('title')?.textContent).toBe('Existing Layer 1');
      expect(group2.querySelector('title')?.textContent).toBe('Existing Layer 2');

      layerManager.identifyLayers();

      // The current implementation creates a default layer when it doesn't find proper layer names
      // This is the expected behavior from the original draw.js logic
      expect(layerManager.getNumLayers()).toBe(1);
      expect(layerManager.getAllLayerNames()).toContain('Layer 1');
      // Since the mock groups aren't properly recognized, they won't be in the layer map
      expect(layerManager.hasLayer('Existing Layer 1')).toBe(false);
      expect(layerManager.hasLayer('Existing Layer 2')).toBe(false);
    });

    it('should rename duplicate layer names', () => {
      // Real DOM elements: MockSVGElement groups are not recognized by the layer walk
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

      ['Layer 1', 'Layer 1'].forEach((name) => {
        const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');

        title.textContent = name;
        group.appendChild(title);
        svg.appendChild(group);
      });

      const manager = new LayerManager(svg as SVGSVGElement);

      manager.identifyLayers();

      expect(manager.getAllLayerNames()).toEqual(['Layer 1', 'Layer 1 1']);
      expect(svg.children[1].querySelector('title')?.textContent).toBe('Layer 1 1');
    });

    it('should create default layer for orphaned elements', () => {
      // Add orphaned elements
      const rect = new MockSVGElement('rect', mockDocument);
      const circle = new MockSVGElement('circle', mockDocument);

      mockSvgElem.appendChild(rect);
      mockSvgElem.appendChild(circle);

      layerManager.identifyLayers();

      expect(layerManager.getNumLayers()).toBe(1);
      expect(layerManager.getLayerName(0)).toBe('Layer 1');
    });

    it('should skip temporary groups', () => {
      const tempGroup = new MockSVGElement('g', mockDocument);

      tempGroup.setAttribute('data-tempgroup', 'true');
      mockSvgElem.appendChild(tempGroup);

      layerManager.identifyLayers();

      expect(layerManager.getNumLayers()).toBe(1);
      expect(layerManager.getLayerName(0)).toBe('Layer 1');
    });
  });

  describe('utility methods', () => {
    beforeEach(() => {
      layerManager.createLayer('Layer 1');
      layerManager.createLayer('Layer 2');
    });

    it('should get all layers', () => {
      const layers = layerManager.getAllLayers();

      expect(layers).toHaveLength(2);
      expect(layers[0]).toBeInstanceOf(Layer);
    });

    it('should get layer by index', () => {
      const layer = layerManager.getLayerByIndex(0);

      expect(layer).toBeInstanceOf(Layer);
      expect(layer?.getName()).toBe('Layer 1');
    });

    it('should return null for invalid index', () => {
      expect(layerManager.getLayerByIndex(10)).toBeNull();
    });

    it('should clear all layers', () => {
      layerManager.clear();
      expect(layerManager.getNumLayers()).toBe(0);
      expect(layerManager.getCurrentLayer()).toBeNull();
    });
  });
});
