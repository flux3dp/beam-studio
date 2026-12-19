import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { subscribeDocumentSignals } from '@core/helpers/browserCopies/signals';
import useI18n from '@core/helpers/useI18n';

import type { ProjectionCache } from './projection';
import { buildProjection, createProjectionCache, emptyProjection, markDirty } from './projection';
import { flattenRows, normalizeQuery } from './rows';
import { getScopedLayers, getScopeKey } from './scope';
import { getSelectedArtwork } from './selection';
import { useObjectListStore } from './store';
import type { ObjectEntry, Projection, Row } from './types';

/** Attributes that change what a row says or whether it can be used; geometry and transforms are not among them */
const OBSERVED_ATTRIBUTES = [
  'data-bitmap',
  'data-color',
  'data-dxf',
  'data-fit-text',
  'data-imageborder',
  'data-fullcolor',
  'data-lock',
  'data-next-sibling',
  'data-object-name',
  'data-original-layer',
  'data-params-label',
  'data-pass-through',
  'data-svg',
  'data-symbol-instance',
  'data-tempgroup',
  'data-textpath',
  'data-textpath-g',
  'display',
  'id',
  'style',
  'visibility',
];

export interface RevealRequest {
  key: string;
  nonce: number;
}

export interface ObjectListModel {
  /** Selected objects the search hides */
  hiddenSelectedCount: number;
  /** Search state of the rendered rows, which can lag behind the input. */
  isSearching: boolean;
  matchCount: number;
  /** Tell the model that the list itself is about to select `entries`, so it does not reveal them */
  noteListSelection: (entries: ObjectEntry[]) => void;
  projection: Projection;
  query: string;
  /** Scroll a row into view once it is in the list (after a layer it moved to opens) */
  requestReveal: (key: string) => void;
  reveal: null | RevealRequest;
  rows: Row[];
  selectedKeys: ReadonlySet<string>;
}

const signatureOf = (keys: Iterable<string>): string => [...keys].sort().join(' ');

/**
 * Rebuild when the drawing changes in a way a row can show: structure (add, delete, reorder,
 * temporary selection groups), text and the attributes above. Bursts collapse into one rebuild per
 * frame. Nothing is observed while the list is closed.
 */
const useDocumentRevision = (isActive: boolean, layers: unknown, cache: ProjectionCache): number => {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!isActive) return undefined;

    const root = document.getElementById('svgcontent');
    let frame = 0;
    const schedule = () => {
      if (frame) return;

      frame = requestAnimationFrame(() => {
        frame = 0;
        setRevision((value) => value + 1);
      });
    };
    const observer = root
      ? new MutationObserver((records) => {
          markDirty(cache, records, root);
          schedule();
        })
      : null;

    observer?.observe(root!, {
      attributeFilter: OBSERVED_ATTRIBUTES,
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });

    const unsubscribe = subscribeDocumentSignals((signal) => {
      if (signal.type !== 'replaced') return;

      useObjectListStore.getState().enterScope(getScopeKey());
      cache.entries = new WeakMap();
      schedule();
    });

    return () => {
      observer?.disconnect();
      unsubscribe();

      if (frame) cancelAnimationFrame(frame);
    };
  }, [cache, isActive, layers]);

  return revision;
};

export const useObjectListModel = (isActive: boolean): ObjectListModel => {
  const { topbar } = useI18n();
  const layers = useLayerStore((state) => state.layers);
  const currentLayerName = useLayerStore((state) => state.currentLayerName);
  const historyVersion = useHistoryStore((state) => state.version);
  const selectedElements = useSelectedElementStore((state) => state.selectedElements);
  // rows already read stay valid until a mutation touches them; the list mounts this per opening,
  // so edits made while it was closed are always read afresh
  const [cache] = useState(createProjectionCache);
  const revision = useDocumentRevision(isActive, layers, cache);
  const query = useObjectListStore((state) => state.query);
  const expanded = useObjectListStore((state) => state.expanded);
  const searchCollapsed = useObjectListStore((state) => state.searchCollapsed);
  const deferredQuery = normalizeQuery(useDeferredValue(query));

  // a new document (or canvas) starts with its own query, disclosure, focus and anchor
  useLayoutEffect(() => {
    if (isActive) useObjectListStore.getState().enterScope(getScopeKey());
  }, [isActive, layers]);

  const projection = useMemo(
    () =>
      isActive
        ? buildProjection(getScopedLayers(), {
            cache,
            currentLayerName,
            root: document.getElementById('svgcontent'),
            tagNames: topbar.tag_names,
          })
        : emptyProjection,
    // historyVersion and revision only say when to read the drawing again
    // eslint-disable-next-line hooks/exhaustive-deps
    [cache, isActive, layers, currentLayerName, historyVersion, revision, topbar.tag_names],
  );

  const selectedKeys = useMemo(() => {
    const keys = new Set<string>();

    if (!isActive) return keys;

    getSelectedArtwork().forEach((element) => {
      const entry = projection.byElement.get(element);

      if (entry) keys.add(entry.key);
    });

    return keys;
    // selectedElements only says when the editor's selection changed
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isActive, projection, selectedElements]);

  const { filteredOut, matchCount, rows } = useMemo(
    () => flattenRows(projection, { expanded, query: deferredQuery, searchCollapsed }),
    [projection, expanded, deferredQuery, searchCollapsed],
  );

  const hiddenSelectedCount = useMemo(
    () => [...selectedKeys].filter((key) => filteredOut.has(key)).length,
    [selectedKeys, filteredOut],
  );

  const [reveal, setReveal] = useState<null | RevealRequest>(null);
  const expectedSignature = useRef<null | string>(null);
  // A move from the Objects panel can keep the same selection in a newly collapsed layer.
  const signature = useMemo(
    () => signatureOf([...selectedKeys].map((key) => `${projection.byKey.get(key)?.layerKey}/${key}`)),
    [projection, selectedKeys],
  );

  const revealSelection = useCallback(() => {
    // A selection made outside the list supersedes the last list click.
    // Preserve a range anchor only while it belongs to that selection.
    const store = useObjectListStore.getState();
    const anchor = selectedKeys.size === 1 ? selectedKeys.values().next().value : store.anchorKey;

    if (store.anchorKey !== anchor || (anchor && !selectedKeys.has(anchor))) {
      store.setAnchorKey(anchor && selectedKeys.has(anchor) ? anchor : null);
    }

    if (selectedKeys.size === 0) return;

    const layerKeys = new Set<string>();
    let first: null | string = null;

    projection.layers.forEach((layer) => {
      layer.objects.forEach((entry) => {
        if (!selectedKeys.has(entry.key)) return;

        layerKeys.add(layer.key);
        first ??= entry.key;
      });
    });
    store.expand(layerKeys);

    if (first) setReveal((previous) => ({ key: first!, nonce: (previous?.nonce ?? 0) + 1 }));
  }, [projection, selectedKeys]);

  // the first opening in a document starts with the current layer and the selection's layers open
  const readyScope = isActive && projection !== emptyProjection ? getScopeKey() : null;

  useEffect(() => {
    if (!readyScope) return;

    const store = useObjectListStore.getState();

    if (!store.isInitialized) {
      const current = projection.layers.find(({ name }) => name === currentLayerName);

      if (current) store.expand([current.key]);

      store.markInitialized();
    }

    revealSelection();
    expectedSignature.current = null;
    // Only on open or when another canvas or document replaces the current rows.
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [readyScope]);

  // a selection made on the canvas (or anywhere but the list) is revealed: its layers open, its first row scrolls into view
  const previousSignature = useRef(signature);

  useEffect(() => {
    if (previousSignature.current === signature) return;

    previousSignature.current = signature;

    const expected = expectedSignature.current;

    expectedSignature.current = null;

    if (expected === signature) return;

    revealSelection();
  }, [revealSelection, signature]);

  const requestReveal = useCallback(
    (key: string) => setReveal((previous) => ({ key, nonce: (previous?.nonce ?? 0) + 1 })),
    [],
  );

  const noteListSelection = useCallback((entries: ObjectEntry[]) => {
    expectedSignature.current = signatureOf(entries.map(({ key, layerKey }) => `${layerKey}/${key}`));
  }, []);

  return {
    hiddenSelectedCount,
    isSearching: Boolean(deferredQuery),
    matchCount,
    noteListSelection,
    projection,
    query,
    requestReveal,
    reveal,
    rows,
    selectedKeys,
  };
};
