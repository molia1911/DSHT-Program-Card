const HANDLER_NAME = /^[a-z0-9][a-z0-9._:/-]{0,95}$/;

export const SCENE_RUNTIME_HANDLER_SUFFIX = "/scene-runtime";

export const SCENE_RUNTIME_HOST_METHODS = Object.freeze({
  read: "sceneRuntime.read",
  advance: "sceneRuntime.advance",
});

export function sceneRuntimeHandlerName(pluginName) {
  if (typeof pluginName !== "string" || !HANDLER_NAME.test(pluginName)) {
    throw new TypeError("Scene Runtime requires a valid plugin name");
  }
  return pluginName + SCENE_RUNTIME_HANDLER_SUFFIX;
}
