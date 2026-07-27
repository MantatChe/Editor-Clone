// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import TodoListEditing from './todolistediting.js';
import TodoListUI from './todolistui.js';

/** Aggregate to-do list feature plugin. */
export default class TodoList extends Plugin {
	static override readonly pluginName = 'TodoList';
	static override readonly requires = [TodoListEditing, TodoListUI];
}
