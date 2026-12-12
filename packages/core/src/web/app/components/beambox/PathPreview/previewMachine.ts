import { create } from 'zustand';

// Reuse the toolbar's discovery result. A second subscription would initially
// report no devices, even for an already connected job that needs native export.
export const usePreviewMachine = create<boolean>(() => false);
