import autoAlign from '@core/app/svgedit/autoAlign';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import isDev from '@core/helpers/is-dev';
import type { IBatchCommand, IHistoryHandler, IUndoManager } from '@core/interfaces/IHistory';

import type { BaseHistoryCommand } from './history';
import history from './history';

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

  constructor() {}

  setHandler(historyEventHandler: IHistoryHandler): void {
    this.handler = historyEventHandler;
  }

  resetUndoStack(): void {
    this.undoStack.length = 0;
    this.undoStackPointer = 0;
  }

  /**
   * Sets the current history aside and starts an empty one, for a mode with its own history that
   * the main document must not see (symbol edit mode, docs/prd/symbol.md §5.6)
   */
  stash(): UndoStash {
    const stashed = { pointer: this.undoStackPointer, stack: this.undoStack };

    this.undoStack = [];
    this.undoStackPointer = 0;

    return stashed;
  }

  /** Drops the current history and puts back one set aside by `stash` */
  restore({ pointer, stack }: UndoStash): void {
    this.undoStack = stack;
    this.undoStackPointer = pointer;
  }

  getUndoStackSize(): number {
    return this.undoStackPointer;
  }

  getRedoStackSize(): number {
    return this.undoStack.length - this.undoStackPointer;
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

    const cmd = this.undoStack[this.undoStackPointer];

    cmd.unapply(this.handler);

    return true;
  }

  redo(): boolean {
    if (this.undoStackPointer >= this.undoStack.length || this.undoStack.length <= 0) return false;

    const cmd = this.undoStack[this.undoStackPointer];

    this.undoStackPointer += 1;
    cmd.apply(this.handler);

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

    if (isDevMode) {
      console.log('add to undo stack: ', cmd.getText());
      console.log('current undo stack: ', this.undoStack);
    }

    this.undoStackPointer = this.undoStack.length;

    const isInitCommand = this.undoStack.length === 1 && cmd.getText() === 'Create Layer';

    // TODO: if you need to add more function during history change,
    // try to revise this function that accept plugin
    if (!isInitCommand) {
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

    const batch = new history.BatchCommand(text);

    batch.addSubCommand(previous);
    batch.addSubCommand(cmd);
    this.undoStack.push(batch);
    this.undoStackPointer = this.undoStack.length;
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
