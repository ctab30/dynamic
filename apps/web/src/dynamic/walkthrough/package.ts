import { DYNAMIC_MOD_PACKAGE_FORMAT, type DynamicModPackage } from "@t3tools/contracts";
import { canonicalJson } from "@t3tools/shared/dynamic/canonicalJson";
import { walkthroughTodoUnsigned } from "@t3tools/shared/dynamic/walkthroughTodo";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The to-do package with the same integrity string the server checks on import. */
export async function walkthroughTodoPackage(): Promise<DynamicModPackage> {
  const unsigned = walkthroughTodoUnsigned();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonicalJson(unsigned)),
  );
  return {
    format: DYNAMIC_MOD_PACKAGE_FORMAT,
    manifest: {
      ...unsigned.manifest,
      capabilities: [...unsigned.manifest.capabilities],
    },
    files: { ...unsigned.files },
    integrity: `sha256-${bytesToBase64(new Uint8Array(digest))}`,
  };
}
