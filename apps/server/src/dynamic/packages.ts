import type { DynamicModPackage, DynamicViewPackage } from "@t3tools/contracts";

import { canonicalJson, sha256Integrity } from "./support.ts";

/**
 * Integrity covers the decoded package (manifest defaults filled in) minus the integrity field,
 * so an exported package always verifies when imported again.
 */
export const modPackageIntegrity = (pkg: Omit<DynamicModPackage, "integrity">): string =>
  sha256Integrity(canonicalJson({ format: pkg.format, manifest: pkg.manifest, files: pkg.files }));

/** A view package covers its mods through their own integrity strings. */
export const viewPackageIntegrity = (pkg: Omit<DynamicViewPackage, "integrity">): string =>
  sha256Integrity(
    canonicalJson({
      format: pkg.format,
      name: pkg.name,
      description: pkg.description,
      theme: pkg.theme,
      mods: pkg.mods.map((mod) => mod.integrity),
    }),
  );
