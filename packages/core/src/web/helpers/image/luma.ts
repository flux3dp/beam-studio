/**
 * Gray level (0–255) of an sRGB color with the BT.601 weights: the same
 * conversion OpenCV's COLOR_BGR2GRAY applies, so the value can be compared
 * with what fluxghost's detectors see.
 */
export const getLuma = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;
