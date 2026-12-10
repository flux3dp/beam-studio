// Ids shared by a setting row and the control it holds, so the control can point at the row's
// visible label (its accessible name) and description (its accessible description)
export const getSettingLabelId = (rowId: string): string => `${rowId}-text`;

export const getSettingDescriptionId = (rowId: string): string => `${rowId}-description`;
