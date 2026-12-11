import type { DynamicDiagnostic, DynamicPackage } from "@t3tools/contracts";
import { part, plural, Plural, T, useGT, useMessages, Var } from "gt-react";
import { useId, useState } from "react";

import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../../components/ui/dialog";
import { Label } from "../../components/ui/label";
import { CodeViewer } from "./CodeViewer";
import { CAPABILITY_LABELS } from "./copy";
import {
  keyedByContent,
  orderSourceFiles,
  packageCapabilities,
  packageMods,
  packageNeedsCodeReview,
} from "./logic";
import { showReceipt } from "./receipt";
import { useDynamicActions } from "./useDynamicActions";

function DiagnosticList({
  diagnostics,
}: {
  readonly diagnostics: ReadonlyArray<DynamicDiagnostic>;
}) {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {keyedByContent(
        diagnostics,
        (diagnostic) =>
          `${diagnostic.code}:${diagnostic.file}:${diagnostic.line}:${diagnostic.column}:${diagnostic.message}`,
      ).map(({ key, item: diagnostic }) => (
        <li key={key} className="flex flex-col gap-1">
          <span>
            <span className="font-mono text-xs text-muted-foreground">
              {diagnostic.file.length > 0 ? `${diagnostic.file}:${diagnostic.line} ` : ""}
            </span>
            {diagnostic.message}
          </span>
          {diagnostic.frame ? (
            <pre className="overflow-x-auto rounded-md bg-muted/50 p-2 font-mono text-xs">
              {diagnostic.frame}
            </pre>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function ReviewBody({
  pkg,
  onDone,
}: {
  readonly pkg: DynamicPackage;
  readonly onDone: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const actions = useDynamicActions();
  const reviewId = useId();
  const mods = packageMods(pkg);
  const capabilities = packageCapabilities(pkg);
  const needsReview = packageNeedsCodeReview(pkg);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{
    readonly message: string;
    readonly diagnostics: ReadonlyArray<DynamicDiagnostic>;
  } | null>(null);
  const name = pkg.format === "dynamic.view/1" ? pkg.name : pkg.manifest.name;

  const importPackage = async () => {
    setBusy(true);
    setFailure(null);
    const result = await actions.importPackage(pkg, {
      onFailure: (error) =>
        setFailure({ message: error.message, diagnostics: error.error?.diagnostics ?? [] }),
    });
    setBusy(false);
    if (result === null) return;
    const count = result.importedModIds?.length ?? mods.length;
    showReceipt({
      message: gt`Imported ${{ name }} as ${plural({ count }, { one: part`${{ count }} unsaved change`, other: part`${{ count }} unsaved changes` })}`,
      undoable: true,
    });
    onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{gt`Import ${{ name }}`}</DialogTitle>
        <DialogDescription>
          <T>
            Imported mods arrive as unsaved changes you can keep or remove. Mods run inside Dynamic
            with full access. These settings prevent accidents; they are not a sandbox.
          </T>
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">
              <Plural n={mods.length} one={<T>1 mod</T>}>
                <T>
                  <Var>{mods.length}</Var> mods
                </T>
              </Plural>
            </h3>
            <ul className="flex flex-col gap-2">
              {mods.map((mod) => (
                <li key={mod.manifest.id} className="flex flex-col">
                  <span className="text-sm">{mod.manifest.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {mod.manifest.author
                      ? gt`By ${{ author: mod.manifest.author.name }}, version ${{ version: mod.manifest.version }}`
                      : gt`Version ${{ version: mod.manifest.version }}`}
                  </span>
                  {mod.manifest.description ? (
                    <span className="text-xs text-muted-foreground">
                      {mod.manifest.description}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">
              <T>What the author says it uses</T>
            </h3>
            {capabilities.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                <T>Nothing beyond its own interface.</T>
              </p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {capabilities.map((capability) => (
                  <li key={capability}>{m(CAPABILITY_LABELS[capability])}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              <T>
                Dynamic checks the code again when it loads and asks before anything risky runs.
              </T>
            </p>
          </section>
          {needsReview ? (
            <section className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold">
                <T>Review the code</T>
              </h3>
              {mods.map((mod) => (
                <div key={mod.manifest.id} className="flex flex-col gap-1">
                  {mods.length > 1 ? <span className="text-sm">{mod.manifest.name}</span> : null}
                  <CodeViewer files={mod.files} order={orderSourceFiles(mod.files, mod.manifest)} />
                </div>
              ))}
              <div className="flex items-center gap-2">
                <Checkbox
                  id={reviewId}
                  checked={reviewed}
                  onCheckedChange={(checked) => setReviewed(checked === true)}
                />
                <Label htmlFor={reviewId}>
                  <T>I read this code and trust it with full access to Dynamic</T>
                </Label>
              </div>
            </section>
          ) : null}
          {failure !== null ? (
            <section role="alert" className="flex flex-col gap-2">
              <p className="text-sm text-destructive-foreground">{failure.message}</p>
              {failure.diagnostics.length > 0 ? (
                <DiagnosticList diagnostics={failure.diagnostics} />
              ) : null}
            </section>
          ) : null}
        </div>
      </DialogPanel>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          <T>Cancel</T>
        </Button>
        <Button
          disabled={busy || !actions.canWrite || (needsReview && !reviewed)}
          onClick={() => void importPackage()}
        >
          <T>Import</T>
        </Button>
      </DialogFooter>
    </>
  );
}

/** Shows what a `dynamic.mod/1` or `dynamic.view/1` package contains before anything loads. */
export function ImportReview({
  pkg,
  onClose,
}: {
  readonly pkg: DynamicPackage | null;
  readonly onClose: () => void;
}) {
  return (
    <Dialog
      open={pkg !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup className="max-w-2xl">
        {pkg !== null ? <ReviewBody pkg={pkg} onDone={onClose} /> : null}
      </DialogPopup>
    </Dialog>
  );
}
