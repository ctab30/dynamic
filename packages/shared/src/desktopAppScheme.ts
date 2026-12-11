/** Dynamic registers its own link schemes so its links never open T3 Code installed beside it. */
export const DESKTOP_APP_SCHEME = "dynamic";
export const DESKTOP_APP_DEVELOPMENT_SCHEME = "dynamic-dev";

export const desktopAppScheme = (development: boolean): string =>
  development ? DESKTOP_APP_DEVELOPMENT_SCHEME : DESKTOP_APP_SCHEME;

// T3 Code's schemes stay accepted so links and windows from T3 Code keep working here.
const DESKTOP_APP_PROTOCOLS = new Set(
  [DESKTOP_APP_SCHEME, DESKTOP_APP_DEVELOPMENT_SCHEME, "t3code", "t3code-dev"].map(
    (scheme) => `${scheme}:`,
  ),
);

/** A desktop renderer protocol of Dynamic or T3 Code, e.g. `dynamic:` or `t3code-dev:`. */
export const isDesktopAppProtocol = (protocol: string): boolean =>
  DESKTOP_APP_PROTOCOLS.has(protocol);

/** App links from Dynamic or T3 Code on any channel. */
export const APP_LINK_PROTOCOL = /^(?:dynamic|t3code)(?:-[a-z]+)?:$/;
