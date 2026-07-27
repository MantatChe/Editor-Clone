// SPDX-License-Identifier: MIT

import { Element } from '../model/element.js';
import { DocumentFragment } from '../model/documentfragment.js';
import { Text } from '../model/text.js';
import type { Writer } from '../model/writer.js';
import { Position } from '../model/position.js';
import type ViewElement from '../view/element.js';
import ViewText from '../view/text.js';
import type ViewNode from '../view/node.js';
import type { ViewDocumentFragment } from '../view/documentfragment.js';
import ElementConsumable from './elementconsumable.js';
import type { UpcastElementResult, UpcastResult } from './upcastdispatcher.js';

/**
 * API surface passed to upcast converter listeners. Like its downcast
 * counterpart, `consumable` is per-pass; a `safeInsert` helper is exposed
 * so converters can attempt schema-respecting inserts without throwing
 * mid-pass.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html
 * @see https://w3c.github.io/editing/docs/editing.html
 */
export interface UpcastConversionApi {
	readonly consumable: ElementConsumable;
	readonly writer: Writer;
	keepEmptyElement: boolean;
	safeInsert(node: Element | Text, position: Position): boolean;
	convertItem(viewItem: ViewNode): Element | Text | null;
	convertChildren(viewElement: ViewElement, modelCursor: Element | DocumentFragment): void;
}

export function createUpcastApi(
	writer: Writer,
	dispatcher: {
		convertNode(viewItem: ViewNode, api: UpcastConversionApi): Element | Text | null;
		convertChildrenInto?(
			viewElement: ViewElement | ViewDocumentFragment,
			api: UpcastConversionApi,
			modelCursor: Element | DocumentFragment,
		): void;
	},
): UpcastConversionApi {
	const consumable = new ElementConsumable();
	const api: UpcastConversionApi = {
		consumable,
		writer,
		keepEmptyElement: false,
		safeInsert(node, position) {
			try {
				writer.insert(node, position);
				return true;
			} catch {
				return false;
			}
		},
		convertItem(viewItem) {
			return dispatcher.convertNode(viewItem, api);
		},
		convertChildren(viewElement, modelCursor) {
			if (dispatcher.convertChildrenInto) {
				dispatcher.convertChildrenInto(viewElement, api, modelCursor);
				return;
			}
			for (const child of viewElement.getChildren()) {
				const converted = api.convertItem(child);
				if (converted) {
					writer.append(converted, modelCursor);
				}
			}
		},
	};
	return api;
}

export function insertUpcastResult(result: UpcastResult, writer: Writer, target: Element): void {
	if ('type' in result && result.type === 'text') {
		if (result.attributes && Object.keys(result.attributes).length > 0) {
			writer.insertText(result.data, result.attributes, target);
		} else {
			writer.appendText(result.data, target);
		}
		return;
	}

	const elResult = result as UpcastElementResult;
	const el = writer.createElement(elResult.name, elResult.attributes);
	writer.append(el, target);

	if (elResult.children) {
		for (const child of elResult.children) {
			insertUpcastResult(child, writer, el);
		}
	}
}

export function isViewElement(node: ViewNode): node is ViewElement {
	return 'name' in node && typeof (node as ViewElement).name === 'string' && !(node instanceof ViewText);
}

export function isViewText(node: ViewNode): node is ViewText {
	return node instanceof ViewText;
}
