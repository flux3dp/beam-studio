import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Selection of a list the way file browsers do it: a click selects one, Ctrl/Cmd+click toggles,
 * Shift+click selects the range from the last clicked item (docs/prd/symbol.md S11).
 */
/** The modifier keys of a selection click; none for a click that only opens the item menu */
export type SelectModifiers = Partial<Pick<React.MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>>;

const useMultiSelect = (ids: string[]) => {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchor = useRef<null | string>(null);

  // drop what is no longer listed
  useEffect(() => {
    setSelected((prev) => {
      if (!prev.size) return prev;

      const available = new Set(ids);
      const next = new Set(Array.from(prev).filter((id) => available.has(id)));

      return next.size === prev.size ? prev : next;
    });
  }, [ids]);

  const onItemClick = useCallback(
    (id: string, event: SelectModifiers = {}) => {
      if (event.shiftKey && anchor.current && ids.includes(anchor.current)) {
        const [from, to] = [ids.indexOf(anchor.current), ids.indexOf(id)].sort((a, b) => a - b);

        setSelected(new Set(ids.slice(from, to + 1)));

        return;
      }

      anchor.current = id;

      if (event.metaKey || event.ctrlKey) {
        setSelected((prev) => {
          const next = new Set(prev);

          if (next.has(id)) next.delete(id);
          else next.add(id);

          return next;
        });
      } else {
        setSelected(new Set([id]));
      }
    },
    [ids],
  );

  const selectAll = useCallback(() => setSelected(new Set(ids)), [ids]);
  const clear = useCallback(() => setSelected(new Set()), []);

  return { clear, onItemClick, selectAll, selected };
};

export default useMultiSelect;
