# P15-S03 Asset Manager

- Adds `@editor-clone/asset-manager` for category-aware image browsing, search, upload, and insertion from inside the editor.
- Adds safe responsive image serialization through `srcset` and `sizes` attributes on the image package.
- Adds `@editor-clone/asset-server`, an in-memory reference HTTP backend with list/search/category/upload endpoints and generated responsive variant metadata.
- Keeps the asset manager backend-agnostic: integrators can provide `assetManager.client` or point `assetManager.endpoint` at the reference server.
