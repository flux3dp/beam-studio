import { useMemo, useState } from 'react';

import currentFileManager from '@core/app/svgedit/currentFileManager';
import CustomCommand from '@core/app/svgedit/history/CustomCommand';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import undoManager from '@core/app/svgedit/history/undoManager';

import { getLayout, setLayout } from './fileScene';
import { decode, encode, projectFor } from './project';
import type { Assembly, Part, Project } from './types';

const selected = new WeakMap<Element, string>();

// Selection is a view choice, independent of the last assembly saved in the
// file. Record just its IDs alongside the existing serialized snapshots.
class AssemblyEdit extends CustomCommand {
  constructor(root: Element, before: string, after: string, previousId: string, nextId: string) {
    super(
      'Assembly Lab',
      () => {
        setLayout(root, after);
        selected.set(root, nextId);
      },
      () => {
        setLayout(root, before);
        selected.set(root, previousId);
      },
    );
  }
}

export default function useProject(parts: Part[], label: string) {
  const root = document.getElementById('svgcontent')!;
  const layout = useHistoryStore(() => getLayout(root));
  const [choice, choose] = useState(() => selected.get(root));
  const [tooLarge, setTooLarge] = useState(false);
  const project = useMemo(() => projectFor(parts, layout, label), [label, layout, parts]);
  const assembly =
    project.assemblies.find((a) => a.id === choice) ?? project.assemblies.find((a) => a.id === project.active)!;
  const select = (id: string) => {
    selected.set(root, id);
    choose(id);
  };
  const save = (next: Project) => {
    const prev = getLayout(root);
    const data = encode(next);

    if (data === prev) return;

    if (!decode(data)) {
      setTooLarge(true);

      return;
    }

    setTooLarge(false);
    setLayout(root, data);
    select(next.active);
    undoManager.addCommandToHistory(new AssemblyEdit(root, prev, data, assembly.id, next.active));
  };
  const update = (next: Assembly) => {
    if (next !== assembly) {
      save({ ...project, active: next.id, assemblies: project.assemblies.map((a) => (a === assembly ? next : a)) });
    }
  };
  const canUndo = undoManager.getNextUndoCommand() instanceof AssemblyEdit;
  const canRedo = undoManager.getNextRedoCommand() instanceof AssemblyEdit;
  const restored = () => {
    choose(selected.get(root));
    setTooLarge(false);
    currentFileManager.setHasUnsavedChanges(true);
  };
  const undo = () => {
    if (canUndo && undoManager.undo()) restored();
  };
  const redo = () => {
    if (canRedo && undoManager.redo()) restored();
  };

  return { assembly, canRedo, canUndo, project, redo, save, select, tooLarge, undo, update };
}
