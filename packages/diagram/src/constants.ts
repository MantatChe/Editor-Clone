// SPDX-License-Identifier: MIT

export const DIAGRAM_MODEL = 'diagram';
export const DIAGRAM_COMMAND = 'diagram';
export const INSERT_DIAGRAM_COMMAND = 'insertDiagram';
export const DIAGRAM_SOURCE_ATTRIBUTE = 'source';
export const DIAGRAM_TYPE_ATTRIBUTE = 'diagramType';
export const DIAGRAM_VIEW_TAG = 'div';
export const DIAGRAM_VIEW_CLASS = 'diagram';
export const DIAGRAM_DATA_TYPE_ATTRIBUTE = 'data-diagram-type';
export const DIAGRAM_WIDGET_CLASS = 'editor-diagram-widget';

/** Known diagram types with their default template source. */
export const DIAGRAM_TEMPLATES: Record<string, string> = {
	flowchart: 'graph TD\n    A[Start] --> B{Decision}\n    B -->|Yes| C[Action]\n    B -->|No| D[End]',
	sequence: 'sequenceDiagram\n    Alice->>Bob: Hello Bob\n    Bob-->>Alice: Hi Alice',
	gantt: 'gantt\n    title Project Schedule\n    dateFormat YYYY-MM-DD\n    section Phase 1\n    Task A :a1, 2024-01-01, 30d\n    Task B :after a1, 20d',
	classDiagram: 'classDiagram\n    Animal <|-- Duck\n    Animal <|-- Fish\n    Animal : +int age\n    Animal : +String gender\n    Animal: +isMammal()\n    Duck : +String beakColor\n    Duck : +swim()\n    Fish : +int sizeInFeet\n    Fish : +canEat()',
	stateDiagram: 'stateDiagram-v2\n    [*] --> Still\n    Still --> [*]\n    Still --> Moving\n    Moving --> Still\n    Moving --> Crash\n    Crash --> [*]',
	erDiagram: 'erDiagram\n    CUSTOMER ||--o{ ORDER : places\n    ORDER ||--|{ LINE-ITEM : contains\n    CUSTOMER }|..|{ DELIVERY-ADDRESS : uses',
	pie: 'pie title Pets adopted by volunteers\n    "Dogs" : 386\n    "Cats" : 85\n    "Rats" : 15',
	mindmap: 'mindmap\n  root((mindmap))\n    Origins\n      Long history\n      Popularisation\n    Research\n      On effectiveness\n      On features',
};

/** Default diagram type when none is specified. */
export const DEFAULT_DIAGRAM_TYPE = 'flowchart';

// Aliases used by diagramconversion.ts / index.ts
export const DIAGRAM_VIEW = DIAGRAM_VIEW_TAG;
export const DIAGRAM_ERROR_DATA_ATTRIBUTE = 'data-diagram-error';
export const DIAGRAM_LANGUAGE_ATTRIBUTE = 'diagramLanguage';
export const DIAGRAM_LANGUAGE_DATA_ATTRIBUTE = 'data-diagram-language';
export const DIAGRAM_PREVIEW_DATA_ATTRIBUTE = 'data-diagram-preview';
export const DIAGRAM_STATUS_DATA_ATTRIBUTE = 'data-diagram-status';
export const DIAGRAM_WIDGET_DATA_ATTRIBUTE = 'data-diagram-widget';
