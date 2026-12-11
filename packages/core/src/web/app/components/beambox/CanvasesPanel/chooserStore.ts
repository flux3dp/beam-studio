import { create } from 'zustand';

/** Whether the compact canvas chooser (popover on desktop, sheet on a phone) is open */
export const useCanvasChooserStore = create<{ isOpen: boolean }>(() => ({ isOpen: false }));

export const openCanvasChooser = (): void => useCanvasChooserStore.setState({ isOpen: true });

export const closeCanvasChooser = (): void => useCanvasChooserStore.setState({ isOpen: false });
