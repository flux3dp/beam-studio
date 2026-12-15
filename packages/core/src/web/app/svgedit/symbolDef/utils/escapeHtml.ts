const ENTITIES: Record<string, string> = { '"': '&quot;', '&': '&amp;', "'": '&#39;', '<': '&lt;', '>': '&gt;' };

/**
 * For a name put into an alert message: the alert renders a string message as HTML, and symbol and
 * layer names come from symbol files and documents made elsewhere.
 */
export const escapeHtml = (text: string): string => text.replace(/["&'<>]/g, (char) => ENTITIES[char]);
