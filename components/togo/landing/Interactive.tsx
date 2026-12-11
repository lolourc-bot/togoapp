import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp } from "@/components/togo/icons";
import { askToguitoPublic, type PublicToguitoMessage } from "@/lib/toguito-public";
import { msg, useT } from "@/lib/i18n";

/* ------------------------------------------------------------------ */
/* Toguito on the landing: suggested questions answer instantly from  */
/* `qa`; anything typed goes to the public Toguito (Claude).          */
/* ------------------------------------------------------------------ */

export type ToguitoQA = { q: string; a: string };

const GREETING = msg("¡Hola! Soy Toguito 🐺 Preguntame lo que quieras sobre TOGO, o elegí una de abajo.");

export function ToguitoChat({ qa }: { qa: ToguitoQA[] }) {
  const { t, lang } = useT();
  const [messages, setMessages] = useState<PublicToguitoMessage[]>(() => [{ role: "assistant", content: t(GREETING) }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const asked = new Set(messages.filter((m) => m.role === "user").map((m) => m.content));

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const pick = (item: ToguitoQA) => {
    if (loading) return;
    setMessages((m) => [...m, { role: "user", content: item.q }]);
    setLoading(true);
    timer.current = setTimeout(() => {
      setLoading(false);
      setMessages((m) => [...m, { role: "assistant", content: item.a }]);
    }, 900);
  };

  const send = () => {
    const text = input.trim();
    if (!text || loading) return;
    const next: PublicToguitoMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);
    askToguitoPublic({ data: { messages: next, lang } })
      .then((res) => setMessages((m) => [...m, { role: "assistant", content: res.text }]))
      .catch(() => setMessages((m) => [...m, { role: "assistant", content: t("Tuve un problema para responder. Probá de nuevo.") }]))
      .finally(() => setLoading(false));
  };

  const suggestions = qa.filter((item) => !asked.has(item.q));

  return (
    <div className="flex flex-col overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_24px_60px_rgba(2,114,183,0.12)]">
      <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4 py-3">
        <img src="/toguito.png" alt="" className="h-9 w-auto" />
        <div>
          <div className="text-[14px] font-bold text-[#011726]">Toguito</div>
          <div className="text-[11px] text-[#16A34A]">{t("En línea · respondo con IA")}</div>
        </div>
      </div>
      <div ref={scroller} className="flex h-[320px] flex-col gap-2 overflow-y-auto px-4 py-4">
        <AnimatePresence initial={false}>
          {messages.map((m, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`max-w-[85%] whitespace-pre-wrap rounded-[14px] px-3.5 py-2.5 text-[14px] leading-snug ${
                m.role === "user" ? "self-end rounded-br-[4px] bg-[#0272B7] text-white" : "self-start rounded-bl-[4px] bg-[#F1F5F9] text-[#011726]"
              }`}
            >
              {m.content}
            </motion.div>
          ))}
          {loading ? (
            <motion.div
              key="typing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex gap-1 self-start rounded-[14px] rounded-bl-[4px] bg-[#F1F5F9] px-4 py-3.5"
            >
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-2 w-2 rounded-full bg-[#9CA3AF]"
                  animate={{ y: [0, -4, 0] }}
                  transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
                />
              ))}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
      {suggestions.length ? (
        <div className="flex flex-wrap gap-2 border-t border-[#E2E8F0] px-3 pt-3">
          {suggestions.map((item) => (
            <button
              key={item.q}
              type="button"
              disabled={loading}
              onClick={() => pick(item)}
              className="rounded-full border border-[#0272B7]/40 px-3 py-1.5 text-[12px] font-medium text-[#0272B7] transition hover:bg-[#E8F3FA]"
            >
              {item.q}
            </button>
          ))}
        </div>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className={`flex items-center gap-2 p-3 ${suggestions.length ? "" : "border-t border-[#E2E8F0]"}`}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={800}
          placeholder={t("Escribí tu pregunta…")}
          aria-label={t("Tu pregunta para Toguito")}
          className="h-11 min-w-0 flex-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-[14px] text-[#011726] outline-none transition placeholder:text-[#9CA3AF] focus:border-[#0272B7] focus:bg-white"
        />
        <button
          type="submit"
          aria-label={t("Enviar")}
          disabled={!input.trim() || loading}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0272B7] text-white transition hover:brightness-110 disabled:bg-[#CBD5E1]"
        >
          <ArrowUp size={18} />
        </button>
      </form>
    </div>
  );
}
