// SPDX-License-Identifier: MIT

export { default as View } from './view.js';
export { default as Template } from './template.js';
export type {
	TemplateAttributeInput,
	TemplateBinding,
	TemplateBindChain,
	TemplateDefinition,
	TemplateChildNode,
	TemplateElementNode,
	TemplateIfBinding,
	TemplateIfNode,
	TemplateRepeatNode,
	TemplateTextNode,
} from './template.js';
export { default as ViewCollection } from './viewcollection.js';
export { default as IconView } from './iconview.js';
export { default as ButtonView } from './buttonview.js';
export type { ButtonTooltip, ButtonType } from './buttonview.js';
export { default as ToggleButtonView } from './togglebuttonview.js';
export { default as ListItemView } from './listitemview.js';
export type { ListItemDefinition } from './listitemview.js';
export { default as ListView } from './listview.js';
export { default as DropdownView } from './dropdownview.js';
export { default as MenuBarView } from './menubarview.js';
export type { MenuItemDefinition } from './menubarview.js';
export { default as BalloonPanelView } from './balloonpanelview.js';
export type { BalloonPanelAnchor, BalloonPanelPosition } from './balloonpanelview.js';
export { default as DialogView, isModalDialogOpen } from './dialogview.js';
export type { DialogViewOptions } from './dialogview.js';
export { default as DataDialogView, type DataDialogViewOptions } from './datadialogview.js';
export {
	default as HtmlPanelView,
	type DialogDataApi,
	type DialogDataUpdate,
	type HtmlPanelDataContext,
	type HtmlPanelLifecycleContext,
	type HtmlPanelViewOptions,
} from './htmlpanelview.js';
export {
	syncPopupPortal,
	type PopupContainerContext,
	type PopupContainerEditorHost,
	type PopupContainerSource,
} from './popupcontainer.js';
export { default as ModalView } from './modalview.js';
export { default as TooltipManager, defaultTooltipManager } from './tooltipmanager.js';
export type { TooltipOptions } from './tooltipmanager.js';
export { default as AriaLiveAnnouncer } from './arialiveannouncer.js';
export type { AriaLivePriority } from './arialiveannouncer.js';
export { default as ElementPathView } from './elementpathview.js';
export type { ElementPathItem } from './elementpathview.js';
export { default as ContextMenuView } from './contextmenuview.js';
export type { ContextMenuItem } from './contextmenuview.js';
export {
	DARK_EDITOR_THEME,
	DARK_THEME_TOKENS,
	DEFAULT_THEME_TOKENS,
	LIGHT_EDITOR_THEME,
	applyThemeTo,
	resolveEditorTheme,
	themeVar,
} from './theme.js';
export type {
	EditorThemeConfig,
	EditorThemeDefinition,
	EditorThemeMode,
	EditorThemePreset,
	EditorThemeStylesheet,
	EditorThemeStylesheetConfig,
	ResolvedEditorTheme,
	ThemeTokenName,
	ThemeTokens,
} from './theme.js';
export { default as ToolbarView } from './toolbarview.js';
export type {
	ToolbarGroup,
	ToolbarGroupItem,
	ToolbarItem,
	ToolbarLocale,
} from './toolbarview.js';
export { default as ComponentFactory } from './componentfactory.js';
export type { ComponentFactoryCallback } from './componentfactory.js';
export { default as EditorUIView } from './editoruiview.js';
export { default as EditorUI } from './editorui.js';
export {
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from './toolbarbuttonhelpers.js';
export {
	UI_MESSAGE_KEYS,
	UI_CY_MESSAGES,
	UI_DE_MESSAGES,
	UI_EN_MESSAGES,
	UI_ZH_CN_MESSAGES,
	applyContentLanguageAttributes,
	applyUiLanguageAttributes,
	createUiLanguageConfig,
	getDefaultUiTranslations,
	resolveLocale,
	translate,
	withDefaultUiLanguageConfig,
	type TranslationSource,
	type UiLanguageAttributesOptions,
	type UiMessageKey,
} from './i18n/index.js';
