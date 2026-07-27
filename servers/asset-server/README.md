# @editor-clone/asset-server

Reference in-memory HTTP backend for `@editor-clone/asset-manager`. It exposes category/search/list/upload routes plus stable file URLs and responsive variant metadata. Uploads are accepted as JSON with `dataUrl` or `dataBase64`; this keeps the reference server dependency-light while the editor-side upload pipeline remains pluggable.
