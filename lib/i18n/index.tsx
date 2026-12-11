import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie, getRequestHeader } from "@tanstack/react-start/server";
import { en } from "./en";
import { pt } from "./pt";

/**
 * TOGO in Spanish, English and Portuguese. Spanish is the source: every text is written in Spanish in the code and
 * wrapped in t("…"); en.ts / pt.ts map that same Spanish text to its translation. Anything not translated yet
 * simply shows in Spanish, so screens can be translated one at a time.
 *
 * The language comes from the `togo_lang` cookie (set when someone picks one), or else from the browser's
 * language, so the server renders the right language from the first visit and hydration matches.
 * `npm run i18n:check` lists the texts still missing a translation.
 */

export type Lang = "es" | "en" | "pt";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "es", label: "Español" },
  { code: "en", label: "English" },
  { code: "pt", label: "Português" },
];

const COOKIE = "togo_lang";
const DICTS: Record<Exclude<Lang, "es">, Record<string, string>> = { en, pt };
const LOCALES: Record<Lang, string> = { es: "es-AR", en: "en-US", pt: "pt-BR" };

const isLang = (v: unknown): v is Lang => v === "es" || v === "en" || v === "pt";

/** First supported language in an Accept-Language header or navigator.languages; Spanish otherwise. */
export function pickLang(prefs: readonly string[]): Lang {
  for (const p of prefs) {
    const base = p.trim().slice(0, 2).toLowerCase();
    if (isLang(base)) return base;
  }
  return "es";
}

const fromHeader = (h: string | undefined) => pickLang((h ?? "").split(",").map((part) => part.split(";")[0] ?? ""));

const readClientCookie = (): string | undefined =>
  document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE}=`))?.split("=")[1];

/** The visitor's language, on the server (cookie or Accept-Language) and in the browser (cookie or navigator). */
export const detectLang = createIsomorphicFn()
  .server((): Lang => {
    const saved = getCookie(COOKIE);
    return isLang(saved) ? saved : fromHeader(getRequestHeader("accept-language"));
  })
  .client((): Lang => {
    const saved = readClientCookie();
    return isLang(saved) ? saved : pickLang(navigator.languages ?? [navigator.language]);
  });

type Vars = Record<string, string | number>;

/**
 * Marks a Spanish text that lives in a constant outside a component, so `i18n:check` finds it; translate it
 * where it's shown with t(text). Returns the text unchanged.
 */
export const msg = (es: string) => es;

function translate(lang: Lang, es: string, vars?: Vars): string {
  const text = lang === "es" ? es : DICTS[lang][es] ?? es;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

// The language for code outside React (toasts, helpers). Only meaningful in the browser: on the server many
// requests share this module, so server-rendered text must go through useT().
let clientLang: Lang = "es";

/** Translate outside components (event handlers, toasts, lib helpers that run in the browser). */
export const tr = (es: string, vars?: Vars) => translate(clientLang, es, vars);
/** BCP-47 locale for dates and numbers outside components. */
export const currentLocale = () => LOCALES[clientLang];

type I18n = { lang: Lang; locale: string; t: (es: string, vars?: Vars) => string; setLang: (l: Lang) => void };

const Ctx = createContext<I18n>({ lang: "es", locale: LOCALES.es, t: (es, vars) => translate("es", es, vars), setLang: () => {} });

export function LangProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  clientLang = lang;

  useEffect(() => {
    document.documentElement.lang = lang;
    // Remember the detected language too, so the server and the app agree on every later visit.
    if (readClientCookie() !== lang) writeCookie(lang);
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    writeCookie(l);
    setLangState(l);
  }, []);

  const value = useMemo<I18n>(
    () => ({ lang, locale: LOCALES[lang], t: (es, vars) => translate(lang, es, vars), setLang }),
    [lang, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function writeCookie(l: Lang) {
  document.cookie = `${COOKIE}=${l}; path=/; max-age=${60 * 60 * 24 * 365 * 2}; samesite=lax`;
}

export const useT = () => useContext(Ctx);
