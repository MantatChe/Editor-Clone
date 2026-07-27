// SPDX-License-Identifier: MIT

export const INSERT_DATE_TIME_COMMAND = 'insertDateTime';

export const DEFAULT_INSERT_DATE_TIME_FORMATS = Object.freeze([
	Object.freeze({ label: 'Date', format: '%x' }),
	Object.freeze({ label: 'Time', format: '%X' }),
	Object.freeze({ label: 'Date and time', format: '%c' }),
]);
