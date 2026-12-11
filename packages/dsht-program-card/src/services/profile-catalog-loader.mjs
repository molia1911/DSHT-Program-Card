import { isProfileCatalogValid } from "./profile-compatibility-resolver.mjs";

function catalogLoaderError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function freeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freeze(child);
  return Object.freeze(value);
}

/**
 * Binds a server-owned, package-imported Profile Catalog to the trusted
 * resolver interface. Do not pass card declarations, browser data, or a
 * remote/untrusted response as `catalog`.
 *
 * The loader validates and snapshots the package value once. Each call returns
 * a fresh copy so a resolver or caller cannot mutate the package baseline.
 */
export function createPackageOwnedProfileCatalogLoader({ catalog } = {}) {
  if (!isProfileCatalogValid(catalog)) {
    throw catalogLoaderError(
      "PROFILE_CATALOG_INVALID",
      "The package-owned Profile Catalog must satisfy the v1 schema and uniqueness rules",
    );
  }

  const packageSnapshot = freeze(structuredClone(catalog));

  return async function loadProfileCatalog({ signal } = {}) {
    signal?.throwIfAborted?.();
    return structuredClone(packageSnapshot);
  };
}
