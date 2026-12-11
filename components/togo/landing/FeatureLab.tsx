import { motion } from "framer-motion";
import {
  Banknote,
  DollarSign,
  User,
  Building2,
  Sparkles,
  Mic,
  CalendarRange,
  Timer,
  HeartPulse,
  MessageCircle,
  type LucideIcon,
} from "@/components/togo/icons";
import { msg, useT } from "@/lib/i18n";

/**
 * "Why TOGO" laid out as a Lab week: each day is a theme and each session card is a differentiator.
 * Cards drop into the grid one by one when the section scrolls into view, like sessions being dragged in.
 */

type Card = { Icon: LucideIcon; title: string; desc: string };
type Day = { day: string; theme: string; cards: Card[] };

const DAYS: Day[] = [
  {
    day: msg("Lun"),
    theme: msg("Cobros"),
    cards: [
      { Icon: Banknote, title: msg("Cobrá con Mercado Pago"), desc: msg("La cuota de tus atletas, en pesos y sin perseguir transferencias.") },
      { Icon: DollarSign, title: msg("Cobros automáticos"), desc: msg("La cuota se cobra sola todos los meses.") },
    ],
  },
  {
    day: msg("Mar"),
    theme: msg("Para todos"),
    cards: [
      { Icon: User, title: msg("Coaches"), desc: msg("Independientes, con 3 atletas o con 300.") },
      { Icon: Building2, title: msg("Clubes y gimnasios"), desc: msg("Clases, cupos, socios, cuotas y caja.") },
    ],
  },
  {
    day: msg("Mié"),
    theme: msg("Toguito"),
    cards: [
      { Icon: Sparkles, title: msg("Asistente con IA"), desc: msg("Te responde dudas de la plataforma, cobros y programas.") },
      { Icon: Mic, title: msg("Planificá por voz"), desc: msg("Dictale la sesión a Toguito y la arma por vos.") },
    ],
  },
  {
    day: msg("Jue"),
    theme: msg("Planificación"),
    cards: [
      { Icon: CalendarRange, title: msg("Varias sesiones por día"), desc: msg("Doble turno, fuerza a la mañana y fondo a la tarde.") },
      { Icon: Timer, title: msg("Circuitos listos para usar"), desc: msg("AMRAP, EMOM, TABATA y superseries.") },
    ],
  },
  {
    day: msg("Vie"),
    theme: msg("Seguimiento"),
    cards: [
      { Icon: HeartPulse, title: msg("Bienestar y Strava"), desc: msg("Cómo llega cada atleta y lo que hizo afuera.") },
      { Icon: MessageCircle, title: msg("Mensajes"), desc: msg("Hablá con tu equipo sin usar tu WhatsApp.") },
    ],
  },
];

export function FeatureLab() {
  const { t } = useT();
  return (
    <div className="overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_24px_60px_rgba(2,114,183,0.12)]">
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-2 truncate text-[12px] font-medium text-[#6B7280]">{t("Lab · Por qué TOGO · Semana 1")}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
        {DAYS.map((d, di) => (
          <div
            key={d.day}
            className="flex flex-col gap-2.5 border-b border-[#F1F5F9] bg-[#F8FAFC]/60 p-3 last:border-b-0 sm:border-r lg:border-b-0 lg:last:border-r-0"
          >
            <div className="flex items-baseline justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">{t(d.day)}</span>
              <span className="text-[13px] font-bold text-[#011726]">{t(d.theme)}</span>
            </div>
            {d.cards.map(({ Icon, title, desc }, ci) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: -28, rotate: -3, scale: 0.96 }}
                whileInView={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ delay: (di * 2 + ci) * 0.12, type: "spring", stiffness: 260, damping: 20 }}
                whileHover={{ y: -3 }}
                className="group rounded-[12px] border border-[#E2E8F0] bg-white p-3 shadow-[0_1px_2px_rgba(1,23,38,0.04),0_4px_12px_rgba(1,23,38,0.04)] transition-shadow hover:border-[#0272B7]/30 hover:shadow-[0_10px_28px_rgba(2,114,183,0.14)]"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#E8F3FA] text-[#0272B7] transition-colors group-hover:bg-[#0272B7] group-hover:text-white">
                    <Icon size={16} />
                  </span>
                  <span className="text-[14px] font-bold leading-tight text-[#011726]">{t(title)}</span>
                </div>
                <p className="mt-2 text-[12.5px] leading-snug text-[#6B7280]">{t(desc)}</p>
              </motion.div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
