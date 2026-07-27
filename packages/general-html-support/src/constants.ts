// SPDX-License-Identifier: MIT

/** Block object storing preserved outerHTML for unknown-but-allowed elements. */
export const HTML_OBJECT_MODEL = 'htmlObject';

/** Serialized outerHTML preserved across model round-trips. */
export const HTML_CONTENT_ATTRIBUTE = 'htmlContent';

/** Sanitized attributes preserved on known model elements handled by other features. */
export const HTML_ATTRIBUTES_ATTRIBUTE = 'htmlAttributes';
