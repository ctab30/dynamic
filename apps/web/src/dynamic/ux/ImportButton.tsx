import type { DynamicPackage } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { useRef, useState } from "react";

import { Button } from "../../components/ui/button";
import { toastManager } from "../../components/ui/toast";
import { ImportReview } from "./ImportReview";
import { parseDynamicPackage } from "./logic";

const MAX_PACKAGE_BYTES = 8 * 1024 * 1024;

/** Picks a `dynamic-view.json` or `dynamic-mod.json` and opens its review. */
export function ImportButton({ disabled }: { readonly disabled?: boolean }) {
  const gt = useGT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pkg, setPkg] = useState<DynamicPackage | null>(null);

  const readFile = async (file: File) => {
    const title = gt`Could not import ${{ file: file.name }}`;
    if (file.size > MAX_PACKAGE_BYTES) {
      toastManager.add({ type: "error", title, description: gt`The file is larger than 8 MB.` });
      return;
    }
    const parsed = parseDynamicPackage(await file.text());
    if (parsed.ok) {
      setPkg(parsed.package);
      return;
    }
    toastManager.add({
      type: "error",
      title,
      description:
        parsed.reason === "json"
          ? gt`The file is not JSON. Choose a dynamic-view.json or dynamic-mod.json file.`
          : gt`The file is not a Dynamic mod or view package.`,
    });
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void readFile(file);
        }}
      />
      <Button
        size="xs"
        variant="outline"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <T>Import…</T>
      </Button>
      <ImportReview pkg={pkg} onClose={() => setPkg(null)} />
    </>
  );
}
