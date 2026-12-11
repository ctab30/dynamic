import { getResolvedOrResolveTheme, registerCustomTheme, type DiffsTheme } from "@pierre/diffs";

/** pierre-light recolored with the Native code palette (below). */
export const READABLE_LIGHT_THEME_NAME = "t3-light";

const MIN_CONTRAST = 4.5;
// The darkest light code surface is a changed word on a deleted line (#f8d3d4, luminance
// 0.71), rounded down for margin.
const DARKEST_SURFACE_LUMINANCE = 0.69;

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function contrastOnLightCode(rgb: readonly [number, number, number]): number {
  const [r, g, b] = rgb.map(channelLuminance) as [number, number, number];
  return (DARKEST_SURFACE_LUMINANCE + 0.05) / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** Darkens a #rrggbb(aa) color in steps that keep its hue until it reads on light code. */
export function readableOnLightCode(color: string, minContrast = MIN_CONTRAST): string {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color);
  if (!match) return color;
  let rgb = [0, 2, 4].map((start) => Number.parseInt(match[1]!.slice(start, start + 2), 16)) as [
    number,
    number,
    number,
  ];
  if (contrastOnLightCode(rgb) >= minContrast) return color;
  while (contrastOnLightCode(rgb) < minContrast) {
    rgb = rgb.map((channel) => Math.floor(channel * 0.96)) as [number, number, number];
  }
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}${match[2] ?? ""}`;
}

type ZedTheme = NonNullable<DiffsTheme["zed"]>;
type SyntaxStyle = NonNullable<ZedTheme["style"]["syntax"]>[string];

/** The Native code palette: four muted hues (OKLCH chroma 0.095, none in the 235-300 degree HSL
 * band) plus neutral ink, as doctrine §3.4 allows. Each clears 6.5:1 on its code surface. */
const NATIVE_SYNTAX = {
  light: {
    keyword: "#874251",
    string: "#2d693d",
    entity: "#0e6288",
    constant: "#7f4e15",
    ink: "#262626",
    quiet: "#636363",
    comment: "#6b6b6b",
  },
  dark: {
    keyword: "#f0a1af",
    string: "#8ecc9a",
    entity: "#7bc5ef",
    constant: "#e5ae78",
    ink: "#dddddd",
    quiet: "#9a9a9a",
    comment: "#8e8e8e",
  },
} as const;

type NativeSyntaxRole = keyof (typeof NATIVE_SYNTAX)["light"];

function nativeSyntaxRole(scope: string): NativeSyntaxRole | null {
  if (scope.startsWith("diff.") || scope === "embedded" || scope.startsWith("emphasis")) {
    return null;
  }
  if (scope.startsWith("comment") || scope === "hint" || scope === "markup.quote") return "comment";
  if (scope === "markup.strikethrough" || scope === "predictive") return "comment";
  if (scope.startsWith("string.special.symbol")) return "constant";
  if (scope.startsWith("string") || scope.startsWith("markup.raw")) return "string";
  if (scope === "template_string" || scope === "text.literal") return "string";
  if (/^(keyword|at_keyword|preproc|punctuation\.special|link_uri|markup\.italic)/.test(scope)) {
    return scope === "keyword.operator" ? "quiet" : "keyword";
  }
  if (/^(tag|tag_name|selector$|markup\.heading|markup\.list|title)/.test(scope)) {
    return scope === "tag.component" ? "entity" : "keyword";
  }
  if (/^(number|boolean|value|plain_value|unit|constant|color|variant|markup\.bold)/.test(scope)) {
    return "constant";
  }
  if (/^(variable\.(builtin|special|language)|this|self|label|namespace)$/.test(scope)) {
    return "constant";
  }
  if (/^(function|method|type|constructor|class|enum|decorator|attribute)/.test(scope)) {
    return "entity";
  }
  if (
    /^(selector\.|id_name|property\.(css|definition)|property_name|markup\.link|link_text)/.test(
      scope,
    )
  ) {
    return "entity";
  }
  if (scope === "primary") return "entity";
  if (/^(operator|punctuation|selector\.pseudo|pseudo_)/.test(scope)) return "quiet";
  if (scope === "variable.parameter") return "quiet";
  return "ink";
}

function nativeSyntax(theme: ZedTheme, appearance: "light" | "dark", name: string): ZedTheme {
  const palette = NATIVE_SYNTAX[appearance];
  const syntax = Object.fromEntries(
    Object.entries(theme.style.syntax ?? {}).map(([scope, style]): [string, SyntaxStyle] => {
      const role = nativeSyntaxRole(scope);
      if (role === null) return [scope, style];
      return [
        scope,
        typeof style === "string" ? palette[role] : { ...style, color: palette[role] },
      ];
    }),
  );
  return { ...theme, name, style: { ...theme.style, syntax } };
}

export const NATIVE_DARK_THEME_NAME = "t3-dark";

// Themes resolve on the main thread and reach the diff workers already resolved.
registerCustomTheme(
  READABLE_LIGHT_THEME_NAME,
  async () => {
    const base = await getResolvedOrResolveTheme("pierre-light", "highlights");
    if (!base.zed) throw new Error("pierre-light has no Highlights palette");
    return nativeSyntax(base.zed, "light", READABLE_LIGHT_THEME_NAME);
  },
  "zed",
);

registerCustomTheme(
  NATIVE_DARK_THEME_NAME,
  async () => {
    const base = await getResolvedOrResolveTheme("pierre-dark", "highlights");
    if (!base.zed) throw new Error("pierre-dark has no Highlights palette");
    return nativeSyntax(base.zed, "dark", NATIVE_DARK_THEME_NAME);
  },
  "zed",
);
