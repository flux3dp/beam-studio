import { create } from 'zustand';

// All Start entry points share this guard, including F2 and the Promark hardware button.
export const usePreparingJob = create<boolean>(() => false);
