import { createProgramCardPluginDefinition } from "./src/production-plugin.mjs";

export {
  createProgramCardPluginDefinition,
} from "./src/production-plugin.mjs";
export {
  RUNTIME_PROFILE_PACK_SCHEMA_VERSION,
  createRuntimeProfilePackOptions,
} from "./src/runtime-profile-pack.mjs";

export const profilePackStatus = "unconfigured";

export default createProgramCardPluginDefinition({
  profilePack: null,
});
