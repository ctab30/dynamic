import { DYNAMIC_MOD_PACKAGE_FORMAT } from "@t3tools/contracts";

/**
 * The to-do list the walkthrough installs through the real mod package format.
 * `sidebar.footer` is a flow slot, so the list sits in the sidebar instead of covering chrome.
 */

export const WALKTHROUGH_TODO_MOD_ID = "walkthrough-todos";

/** The demo list. Replaying the tour writes this same set, so tasks never accumulate. */
export const WALKTHROUGH_TODO_SEED = [
  { id: "sample-layout", text: "Check the live layout", done: false },
  { id: "sample-keep", text: "Keep this list in a view", done: false },
  { id: "sample-undo", text: "Undo a change", done: false },
] as const;

export function walkthroughTodoSeedItems(): Array<{
  id: string;
  text: string;
  done: boolean;
}> {
  return WALKTHROUGH_TODO_SEED.map((item) => ({
    id: item.id,
    text: item.text,
    done: item.done,
  }));
}

const TODO_TSX = [
  'import { useState } from "react";',
  'import { useModState } from "@dynamic/host";',
  "",
  "export function TodoList() {",
  `  const [items, setItems] = useModState("items", ${JSON.stringify(WALKTHROUGH_TODO_SEED)});`,
  '  const [draft, setDraft] = useState("");',
  "  const list = Array.isArray(items) ? items : [];",
  "  const add = () => {",
  "    const text = draft.trim();",
  '    if (text === "") return;',
  "    setItems([...list, { id: String(Date.now()), text, done: false }]);",
  '    setDraft("");',
  "  };",
  "  return (",
  '    <section className="walkthrough-todos" aria-label="To-Do List">',
  '      <p className="walkthrough-todos-title">To-Do List</p>',
  "      {list.map((item) => (",
  '        <label key={String(item.id)} className="walkthrough-todos-row">',
  "          <input",
  '            type="checkbox"',
  "            checked={item.done === true}",
  "            onChange={() =>",
  "              setItems(",
  "                list.map((entry) =>",
  "                  entry.id === item.id ? { ...entry, done: entry.done !== true } : entry,",
  "                ),",
  "              )",
  "            }",
  "          />",
  '          <span className="walkthrough-todos-text" data-done={item.done === true ? "true" : "false"}>',
  '            {String(item.text ?? "")}',
  "          </span>",
  "        </label>",
  "      ))}",
  "      <form",
  '        className="walkthrough-todos-form"',
  "        onSubmit={(event) => {",
  "          event.preventDefault();",
  "          add();",
  "        }}",
  "      >",
  "        <input",
  '          aria-label="New task"',
  "          value={draft}",
  "          onChange={(event) => setDraft(event.target.value)}",
  '          placeholder="Add a task"',
  "        />",
  '        <button type="submit">Add</button>',
  "      </form>",
  "    </section>",
  "  );",
  "}",
  "",
].join("\n");

const TODO_CSS = [
  ".walkthrough-todos {",
  "  display: flex;",
  "  flex-direction: column;",
  "  gap: 6px;",
  "  width: 100%;",
  "  min-width: 0;",
  "  padding: 8px;",
  "  border-radius: 10px;",
  "  background: var(--fill-3);",
  "  color: var(--label-1);",
  "  font-size: 13px;",
  "  line-height: 1.3;",
  "}",
  ".walkthrough-todos-title { margin: 0; font-weight: 600; }",
  ".walkthrough-todos-row { display: flex; align-items: center; gap: 8px; min-width: 0; }",
  ".walkthrough-todos-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }",
  '.walkthrough-todos-text[data-done="true"] { color: var(--label-2); text-decoration: line-through; }',
  ".walkthrough-todos-form { display: flex; gap: 6px; min-width: 0; }",
  ".walkthrough-todos-form input {",
  "  flex: 1;",
  "  min-width: 0;",
  "  border: 0;",
  "  border-bottom: 0.5px solid var(--sep);",
  "  background: transparent;",
  "  color: inherit;",
  "  font: inherit;",
  "  padding: 4px 0;",
  "}",
  ".walkthrough-todos-form button {",
  "  flex: none;",
  "  border: 0;",
  "  background: transparent;",
  "  color: var(--accent-text);",
  "  font: inherit;",
  "  font-weight: 600;",
  "}",
  "",
].join("\n");

export const walkthroughTodoManifest = {
  id: WALKTHROUGH_TODO_MOD_ID,
  name: "To-Do List",
  description: "A list in the sidebar. Add a task and check it off.",
  version: "0.1.0",
  engine: "^1.0.0",
  entry: "mod.tsx",
  css: "mod.css",
  capabilities: ["storage"] as const,
  contributes: [{ kind: "slot" as const, slot: "sidebar.footer", export: "TodoList" }],
};

export const walkthroughTodoFiles = {
  "mod.tsx": TODO_TSX,
  "mod.css": TODO_CSS,
} as const;

/** The package body whose canonical JSON the client and the server both hash. */
export function walkthroughTodoUnsigned() {
  return {
    format: DYNAMIC_MOD_PACKAGE_FORMAT,
    manifest: walkthroughTodoManifest,
    files: walkthroughTodoFiles,
  };
}
