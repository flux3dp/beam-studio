import currentFileManager from '@core/app/svgedit/currentFileManager';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { hashMap } from '@core/helpers/hashHelper';

const showWelcomePage = async () => {
  const res = await toggleUnsavedChangedDialog();

  if (res) {
    window.location.hash = hashMap.welcome;
    currentFileManager.setHasUnsavedChanges(false);
    window.location.reload();
  }
};

export default showWelcomePage;
