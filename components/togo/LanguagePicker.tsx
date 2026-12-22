import { Globe } from "@/components/togo/icons";
import { Select } from "@/components/togo/Dropdown";
import { LANGS, useT, type Lang } from "@/lib/i18n";

/**
 * Language choice. "compact" is a small globe + select for headers and sign-in screens; "full" is a row of
 * options for settings screens.
 */
export function LanguagePicker({ variant = "compact", className = "" }: { variant?: "compact" | "full"; className?: string }) {
  const { lang, setLang, t } = useT();

  if (variant === "full") {
    return (
      <div className={className}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "#011726" }}>{t("Idioma")}</div>
        <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>{t("El idioma en el que ves TOGO en este dispositivo.")}</div>
        <div role="radiogroup" aria-label={t("Idioma")} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {LANGS.map((l) => {
            const on = l.code === lang;
            return (
              <button
                key={l.code}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setLang(l.code)}
                style={{
                  height: 38,
                  padding: "0 16px",
                  borderRadius: 10,
                  border: `1.5px solid ${on ? "#0272B7" : "#E2E8F0"}`,
                  background: on ? "#E8F3FA" : "#FFF",
                  color: on ? "#0272B7" : "#011726",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {l.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <label className={`relative inline-flex items-center gap-1.5 text-[13px] text-[#6B7280] ${className}`}>
      <Globe size={15} aria-hidden="true" />
      <span className="sr-only">{t("Idioma")}</span>
      <Select
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
        className="cursor-pointer appearance-none bg-transparent pr-1 font-medium text-[#011726] outline-none"
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </Select>
    </label>
  );
}
