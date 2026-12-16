import { createFlyleafWorkbenchPluginDefinition } from "./src/production-plugin.mjs";
import { createDeclarativeOpeningPluginDefinition } from "./src/declarative-opening-plugin.mjs";

export {
  createFlyleafWorkbenchPluginDefinition,
} from "./src/production-plugin.mjs";
export {
  RUNTIME_PROFILE_PACK_SCHEMA_VERSION,
  createRuntimeProfilePackOptions,
} from "./src/runtime-profile-pack.mjs";
export {
  DECLARATIVE_OPENING_INJECT,
  createDeclarativeOpeningPluginDefinition,
} from "./src/declarative-opening-plugin.mjs";

export const profilePackStatus = "unconfigured";
export const defaultRuntime = "declarative-opening";

export default createDeclarativeOpeningPluginDefinition();
