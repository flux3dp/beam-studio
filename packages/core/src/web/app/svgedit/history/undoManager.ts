import autoAlign from '@core/app/svgedit/autoAlign';
import { recordCommandCanvas } from '@core/app/svgedit/canvases/historyCanvas';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { retireFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import isDev from '@core/helpers/is-dev';
import type { IBatchCommand, IHistoryHandler, IUndoManager } from '@core/interfaces/IHistory';

import type { BaseHistoryCommand } from './history';
import history from './history';
import { useHistoryStore } from './historyStore';

const isDevMode = isDev();

export interface UndoStash {
  pointer: number;
  stack: BaseHistoryCommand[];
}

export class UndoManager implements IUndoManager {
  private handler: IHistoryHandler | undefined = undefined;
  private undoStackPointer: number = 0;
  private undoStack: BaseHistoryCommand[] = [];
  private undoChangeStackPointer: number = -1;
  private undoableChangeStack: Array<{ attrName: string; elements: Element[]; oldValues: Array<null | string> }> = [];
  /** Counts every change of the history (add, merge, undo, redo, reset) */
  private revision = 0;

  constructor() {}

  setHandler(historyEventHandler: IHistoryHandler): void {
    this.handler = historyEventHandler;
  }

  /**
   * Publishes whether undo()/redo() would do anything, for the Undo/Redo buttons, and bumps the
   * history version so listeners can tell that the history changed.
   */
  private updateHistoryStore(): void {
    const canUndo = this.getUndoStackSize() > 0;
    const canRedo = this.getRedoStackSize() > 0;
    const { version } = useHistoryStore.getState();

    useHistoryStore.setState({ canRedo, canUndo, version: version + 1 });
  }

  /** Changes on every add, merge, undo, redo or reset, so callers can tell whether anything happened */
  getRevision(): number {
    return this.revision;
  }

  /** The command the next Undo would revert, or null */
  getLastCommand(): BaseHistoryCommand | null {
    return this.undoStackPointer > 0 ? this.undoStack[this.undoStackPointer - 1] : null;
  }

  resetUndoStack(): void {
    this.revision += 1;
    this.undoStack.length = 0;
    this.undoStackPointer = 0;
    this.updateHistoryStore();
  }

  /**
   * Sets the current history aside and starts an empty one, for a mode with its own history that
   * the main document must not see (symbol edit mode, docs/prd/symbol.md §5.6)
   */
  stash(): UndoStash {
    const stashed = { pointer: this.undoStackPointer, stack: this.undoStack };

    this.undoStack = [];
    this.undoStackPointer = 0;
    this.revision += 1;
    this.updateHistoryStore();

    return stashed;
  }

  /** Drops the current history and puts back one set aside by `stash` */
  restore({ pointer, stack }: UndoStash): void {
    this.undoStack = stack;
    this.undoStackPointer = pointer;
    this.revision += 1;
    this.updateHistoryStore();
  }

  getUndoStackSize(): number {
    return this.undoStackPointer;
  }

  getRedoStackSize(): number {
    return this.undoStack.length - this.undoStackPointer;
  }

  /** The command the next undo() would revert, if any. */
  getNextUndoCommand(): BaseHistoryCommand | undefined {
    return this.undoStackPointer > 0 ? this.undoStack[this.undoStackPointer - 1] : undefined;
  }

  /** The command the next redo() would re-apply, if any. */
  getNextRedoCommand(): BaseHistoryCommand | undefined {
    return this.undoStackPointer < this.undoStack.length ? this.undoStack[this.undoStackPointer] : undefined;
  }

  getNextUndoCommandText(): string {
    return this.undoStackPointer > 0 ? this.undoStack[this.undoStackPointer - 1].getText() : '';
  }

  getNextRedoCommandText(): string {
    return this.undoStackPointer < this.undoStack.length ? this.undoStack[this.undoStackPointer].getText() : '';
  }

  undo(): boolean {
    if (this.undoStackPointer <= 0) return false;

    this.undoStackPointer--;
    this.revision += 1;

    const cmd = this.undoStack[this.undoStackPointer];

    cmd.unapply(this.handler);
    this.updateHistoryStore();

    return true;
  }

  redo(): boolean {
    if (this.undoStackPointer >= this.undoStack.length || this.undoStack.length <= 0) return false;

    const cmd = this.undoStack[this.undoStackPointer];

    this.undoStackPointer += 1;
    this.revision += 1;
    cmd.apply(this.handler);
    this.updateHistoryStore();

    return true;
  }

  addCommandToHistory(cmd: BaseHistoryCommand): void {
    // FIXME: we MUST compress consecutive text changes to the same element
    // (right now each keystroke is saved as a separate command that includes the
    // entire text contents of the text element)
    // TODO: consider limiting the history that we store here (need to do some slicing)

    // if our stack pointer is not at the end, then we have to remove
    // all commands after the pointer and insert the new command
    if (this.undoStackPointer < this.undoStack.length && this.undoStack.length > 0) {
      this.undoStack = this.undoStack.splice(0, this.undoStackPointer);
    }

    this.undoStack.push(cmd);
    this.revision += 1;
    recordCommandCanvas(cmd);

    if (isDevMode) {
      console.log('add to undo stack: ', cmd.getText());
      console.log('current undo stack: ', this.undoStack);
    }

    this.undoStackPointer = this.undoStack.length;
    this.updateHistoryStore();

    const isInitCommand = this.undoStack.length === 1 && cmd.getText() === 'Create Layer';

    // TODO: if you need to add more function during history change,
    // try to revise this function that accept plugin
    if (!isInitCommand) {
      retireFreshDocument();
      currentFileManager.setHasUnsavedChanges(true);
      autoAlign.collectAlignPoints();
    }
  }

  /**
   * Merge an already-applied follow-up into the latest undo step, or add it as a new step if the
   * pointer moved or the last step involves none of `expectedElement`.
   */
  appendCommandToLast(cmd: BaseHistoryCommand, text: string, expectedElement?: Element | Element[]): void {
    const previous = this.undoStack[this.undoStack.length - 1];

    if (this.undoStackPointer !== this.undoStack.length || this.undoStackPointer === 0) {
      this.addCommandToHistory(cmd);

      return;
    }

    // Outline conversion is asynchronous. If the user managed to create another history entry
    // while it was running, never fold the conversion into that unrelated action.
    if (expectedElement && !previous.elements().some((elem) => [expectedElement].flat().includes(elem))) {
      this.addCommandToHistory(cmd);

      return;
    }

    this.undoStack.pop();
    this.revision += 1;

    const batch = new history.BatchCommand(text);

    batch.addSubCommand(previous);
    batch.addSubCommand(cmd);
    recordCommandCanvas(batch);
    this.undoStack.push(batch);
    this.undoStackPointer = this.undoStack.length;
    this.updateHistoryStore();
    currentFileManager.setHasUnsavedChanges(true);
    autoAlign.collectAlignPoints();
  }

  beginUndoableChange(attrName: string, elems: Element[]): void {
    this.undoChangeStackPointer += 1;

    const p = this.undoChangeStackPointer;
    const elements = elems.filter(Boolean);
    const oldValues = elements.map((elem) => elem.getAttribute(attrName));

    this.undoableChangeStack[p] = { attrName, elements, oldValues };
  }

  finishUndoableChange(): IBatchCommand {
    const p = this.undoChangeStackPointer;

    this.undoChangeStackPointer -= 1;

    const changeset = this.undoableChangeStack[p];
    const { attrName, elements, oldValues } = changeset;
    const batchCmd = new history.BatchCommand(`Change ${attrName}`);

    for (let i = elements.length - 1; i >= 0; i -= 1) {
      const elem = elements[i];
      const changes: { [key: string]: null | string } = {};

      if (!elem) continue;

      changes[attrName] = oldValues[i];

      if (changes[attrName] !== elem.getAttribute(attrName)) {
        batchCmd.addSubCommand(new history.ChangeElementCommand(elem, changes, attrName));
      }
    }

    // TODO: don't know why we need to set this to null
    this.undoableChangeStack[p] = null as any;

    return batchCmd;
  }
}

// singleton
const undoManager = new UndoManager();

export default undoManager;
