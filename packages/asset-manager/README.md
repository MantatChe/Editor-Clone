# @editor-clone/asset-manager

Clean-room in-editor asset browser for images. `AssetManager` wires a searchable/category-aware asset repository, upload command, browser panel, and image insertion command. Responsive variants are inserted as safe `srcset`/`sizes` image attributes when available.

Pair it with `@editor-clone/asset-server` for the reference HTTP backend, or provide a custom `assetManager.client` implementation.
