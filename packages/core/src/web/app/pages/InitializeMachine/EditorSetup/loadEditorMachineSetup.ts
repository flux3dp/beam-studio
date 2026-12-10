/**
 * The editor's setup dialog brings the setup pages with it: it is loaded on first use, and kept out of
 * the import graph of the callers (dialog-caller, the menu), which the setup pages import in turn.
 */
const loadEditorMachineSetup = () => import('./showEditorMachineSetup');

export default loadEditorMachineSetup;
