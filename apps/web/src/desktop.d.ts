// Shared renderer code also runs in Electron, which can provide a Windows title bar.
interface Window {
  titlebar?: { title?: HTMLElement; titlebarElement?: HTMLElement };
}
