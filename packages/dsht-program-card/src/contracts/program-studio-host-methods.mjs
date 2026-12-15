const HANDLER_NAME = /^[a-z0-9][a-z0-9._:/-]{0,95}$/;

export const PROGRAM_STUDIO_OPERATIONS = Object.freeze({
  read: "read",
  exportConfig: "export-config",
  previewConfigImport: "preview-config-import",
  applyConfigImport: "apply-config-import",
  readTargets: "read-targets",
  preview: "preview",
  generate: "generate",
  save: "save",
  selectTarget: "select-target",
  build: "build",
  publish: "publish",
  selectBinding: "select-binding",
  archiveRelease: "archive-release",
  revokeRelease: "revoke-release",
  readRelease: "read-release",
});

export function programStudioHandlerName(pluginName) {
  if (typeof pluginName !== "string" || !HANDLER_NAME.test(pluginName)) {
    throw new TypeError("Program Studio requires a valid plugin name");
  }
  return pluginName + "/studio";
}
