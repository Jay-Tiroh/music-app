export const THEME_NAMES = ['light', 'dark', 'system'] as const;

export type AppTheme = (typeof THEME_NAMES)[number];
