/**
 * Stable browser-to-host method identifiers shared by the server handlers and
 * the browser Stage 1 client. Keep this module platform-neutral.
 */
export const OPENING_SESSION_HOST_METHODS = Object.freeze({
  read: "dsht-program-card/opening-session/read",
  selectProfile: "dsht-program-card/opening-session/select-profile",
  saveDraft: "dsht-program-card/opening-session/save-draft",
  listMaterials: "dsht-program-card/opening-session/list-materials",
  readMaterial: "dsht-program-card/opening-session/read-material",
  prepareInitialization:
    "dsht-program-card/opening-session/prepare-initialization",
});
