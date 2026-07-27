// SPDX-License-Identifier: MIT

export { default as Template } from './template.js';
export { default as TemplateEditing } from './templateediting.js';
export { default as TemplateUI } from './templateui.js';
export { default as InsertTemplateCommand, type InsertTemplateCommandOptions } from './templatecommand.js';
export {
	readTemplateConfig,
	type TemplateConfig,
	type TemplateDefinition,
} from './templateconfig.js';
