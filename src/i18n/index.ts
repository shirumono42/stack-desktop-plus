/**
 * Interface language.
 *
 * The English sentence in the code is the key: `t('Add Folder')`. A missing
 * translation therefore falls back to readable English, and merging upstream
 * changes never needs a key to be invented.
 *
 * The locale is fixed when this module loads and a change reloads the page, so
 * `t()` is safe anywhere, module-level constants included, and no component has
 * to subscribe to anything.
 *
 * Rules (checked by scripts/check-i18n.mjs):
 * - the first argument is a string literal;
 * - variable parts are `{name}` placeholders, never string concatenation;
 * - translations live in ./ja/.
 */
import { createElement, Fragment, type ReactNode } from 'react';
import { ja } from './ja';

export type Locale = 'en' | 'ja';
export type LanguagePreference = 'system' | Locale;

const STORAGE_KEY = 'stack:language';

export function readLanguagePreference(): LanguagePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'en' || value === 'ja' ? value : 'system';
  } catch {
    return 'system';
  }
}

function resolveLocale(preference: LanguagePreference): Locale {
  if (preference !== 'system') return preference;
  const system = typeof navigator === 'undefined' ? '' : (navigator.language ?? '');
  return system.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export const locale: Locale = resolveLocale(readLanguagePreference());

function lookup(source: string): string {
  return locale === 'ja' ? (ja[source] ?? source) : source;
}

export function t(source: string, vars?: Record<string, string | number>): string {
  const text = lookup(source);
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** `t()` for sentences with markup inside them, e.g. a bold word or a link. */
export function tNode(source: string, vars: Record<string, ReactNode>): ReactNode {
  return lookup(source)
    .split(/(\{\w+\})/)
    .map((part, index) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      return createElement(Fragment, { key: index }, name && name in vars ? vars[name] : part);
    });
}

export function setLanguagePreference(preference: LanguagePreference): void {
  try {
    if (preference === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    return;
  }
  if (resolveLocale(preference) !== locale) window.location.reload();
}

/** Call once before the first paint. */
export function initLanguage(): void {
  // Also picks Japanese rather than Chinese glyph shapes in the font fallback.
  document.documentElement.lang = locale;
  // The overlay window shares storage with the main one; keep them in step.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    if (resolveLocale(readLanguagePreference()) !== locale) window.location.reload();
  });
}
