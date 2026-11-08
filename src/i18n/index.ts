import { sk, type Dict } from './sk';

const dictionaries: Record<string, Dict> = { sk };
let current: Dict = sk;

export function setLocale(locale: string) {
  current = dictionaries[locale] ?? sk;
  document.documentElement.lang = locale in dictionaries ? locale : 'sk';
}

/** Typed dictionary access: `t().tasks.title` */
export const t = (): Dict => current;

/** Simple `{placeholder}` interpolation. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export const dateLocale = 'sk-SK';
