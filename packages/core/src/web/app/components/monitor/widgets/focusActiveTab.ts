/** Focus the active tab of the Tabs around `element`, e.g. the Job tab after a preview opened. */
export const focusActiveTab = (element: HTMLElement | null): void => {
  setTimeout(() => {
    element?.closest('.ant-tabs')?.querySelector<HTMLElement>('.ant-tabs-tab-active [role="tab"]')?.focus();
  });
};

export default focusActiveTab;
