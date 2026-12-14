const HANDLER_NAME = /^[a-z0-9][a-z0-9._:/-]{0,95}$/;

export const PROGRAM_STUDIO_OPERATIONS = Object.freeze({
  read: "read",
  generate: "generate",
  save: "save",
  build: "build",
  publish: "publish",
  readRelease: "read-release",
});

export function programStudioHandlerName(pluginName) {
  if (typeof pluginName !== "string" || !HANDLER_NAME.test(pluginName)) {
    throw new TypeError("Program Studio requires a valid plugin name");
  }
  return pluginName + "/studio";
}
