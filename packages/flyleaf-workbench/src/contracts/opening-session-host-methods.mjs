/**
 * Stable browser-to-host method identifiers shared by the server handlers and
 * the browser Stage 1 client. Keep this module platform-neutral.
 */
export const OPENING_SESSION_HOST_METHODS = Object.freeze({
  read: "flyleaf-workbench/opening-session/read",
  selectProfile: "flyleaf-workbench/opening-session/select-profile",
  saveDraft: "flyleaf-workbench/opening-session/save-draft",
  listMaterials: "flyleaf-workbench/opening-session/list-materials",
  readMaterial: "flyleaf-workbench/opening-session/read-material",
  prepareInitialization:
    "flyleaf-workbench/opening-session/prepare-initialization",
});
