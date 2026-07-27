// SPDX-License-Identifier: MIT

export {
	assertAccessibilityAuditPass,
	auditEditorAccessibility,
	auditToolbarRovingTabindex,
	getAccessibleName,
	hasAccessibleName,
	isHiddenFromAudit,
	type AccessibilityAuditOptions,
	type AccessibilityAuditResult,
	type AccessibilityIssue,
	type AccessibilityIssueSeverity,
} from './audit.js';
export {
	P20_KEYBOARD_MATRIX,
	formatKeyboardMatrixMarkdown,
	keyboardMatrixForSurface,
	type KeyboardMatrixEntry,
	type KeyboardMatrixSurface,
} from './keyboardmatrix.js';
