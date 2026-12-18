/**
 * Brand theme per business: a closed set of color tokens and fonts. No
 * arbitrary CSS or HTML ever reaches the page; tokens become CSS variables.
 */
export const THEME_TOKENS = ["ink", "blue", "pale", "soft", "mute", "line", "teal", "white"] as const;
export type ThemeToken = (typeof THEME_TOKENS)[number];

export const DISPLAY_FONTS = ["Poppins"] as const;
export const BODY_FONTS = ["DM Sans"] as const;
export const TEMPLATES = ["costa"] as const;

export type ThemeConfig = {
  template: (typeof TEMPLATES)[number];
  tokens: Record<ThemeToken, string>;
  displayFont: (typeof DISPLAY_FONTS)[number];
  bodyFont: (typeof BODY_FONTS)[number];
};

export const DEFAULT_THEME: ThemeConfig = {
  template: "costa",
  tokens: {
    ink: "#152f40",
    blue: "#a6dcee",
    pale: "#def3fa",
    soft: "#f2f7f9",
    mute: "#566b76",
    line: "#dce5e9",
    teal: "#136881",
    white: "#fffefa",
  },
  displayFont: "Poppins",
  bodyFont: "DM Sans",
};

const HEX = /^#[0-9a-f]{6}$/;

function luminance(hex: string): number {
  const channel = (index: number) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export type ThemeCheck = { ok: true; theme: ThemeConfig } | { ok: false; problems: string[] };

/** Validates an untrusted theme (import file or editor). Text tokens must reach WCAG AA on the surface. */
export function parseTheme(raw: unknown): ThemeCheck {
  const input = (raw ?? {}) as Partial<{ template: string; tokens: Record<string, unknown>; display_font: string; body_font: string; displayFont: string; bodyFont: string }>;
  const problems: string[] = [];
  const tokens = {} as Record<ThemeToken, string>;
  for (const token of THEME_TOKENS) {
    const value = String(input.tokens?.[token] ?? "").trim().toLowerCase();
    if (!HEX.test(value)) problems.push(`El color «${token}» debe ser hexadecimal de seis cifras.`);
    tokens[token] = value;
  }
  const template = input.template ?? "costa";
  const displayFont = input.displayFont ?? input.display_font ?? "Poppins";
  const bodyFont = input.bodyFont ?? input.body_font ?? "DM Sans";
  if (!(TEMPLATES as readonly string[]).includes(template)) problems.push("Plantilla desconocida.");
  if (!(DISPLAY_FONTS as readonly string[]).includes(displayFont)) problems.push("Tipografía de títulos fuera de la lista.");
  if (!(BODY_FONTS as readonly string[]).includes(bodyFont)) problems.push("Tipografía de texto fuera de la lista.");
  if (problems.length === 0) {
    if (contrastRatio(tokens.ink, tokens.white) < 4.5) problems.push("El color de texto no contrasta lo suficiente con el fondo.");
    if (contrastRatio(tokens.mute, tokens.white) < 4.5) problems.push("El texto secundario no contrasta lo suficiente con el fondo.");
  }
  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    theme: {
      template: template as ThemeConfig["template"],
      tokens,
      displayFont: displayFont as ThemeConfig["displayFont"],
      bodyFont: bodyFont as ThemeConfig["bodyFont"],
    },
  };
}

/** CSS custom properties for the menu root. Values were validated as hex colors. */
export function themeStyle(theme: ThemeConfig): Record<string, string> {
  const style: Record<string, string> = {};
  for (const token of THEME_TOKENS) style[`--${token}`] = theme.tokens[token];
  return style;
}
