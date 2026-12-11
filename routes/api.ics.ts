import { createFileRoute } from "@tanstack/react-router";

/**
 * GET /api/ics?title=…&start=YYYYMMDDTHHMMSS&end=…&location=… → a one-event calendar file.
 * Served from a real URL (not a data: link) because the iOS/Android apps can't save data: downloads; opening this URL
 * in the system browser shows the phone's own "Add to calendar" sheet. Times are local (floating), like the class.
 */
const STAMP = /^\d{8}T\d{6}$/;

// iCalendar text escaping: backslash, semicolon, comma and line breaks.
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n").slice(0, 200);

export const Route = createFileRoute("/api/ics")({
  server: {
    handlers: {
      GET: async (ctx) => {
        const q = new URL(ctx.request.url).searchParams;
        const title = q.get("title")?.trim() || "TOGO";
        const start = q.get("start") ?? "";
        const end = q.get("end") ?? "";
        if (!STAMP.test(start) || !STAMP.test(end)) return new Response("bad dates", { status: 400 });
        const location = q.get("location")?.trim() ?? "";
        const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
        const body = [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//TOGO//Clases//ES",
          "CALSCALE:GREGORIAN",
          "METHOD:PUBLISH",
          "BEGIN:VEVENT",
          `UID:${start}-${encodeURIComponent(title).slice(0, 40)}@togo-training.com`,
          `DTSTAMP:${now}`,
          `DTSTART:${start}`,
          `DTEND:${end}`,
          `SUMMARY:${esc(title)}`,
          ...(location ? [`LOCATION:${esc(location)}`] : []),
          "END:VEVENT",
          "END:VCALENDAR",
          "",
        ].join("\r\n");
        const file = `${title.replace(/[^\w\- ]+/g, "").trim() || "clase"}.ics`;
        return new Response(body, {
          headers: {
            "content-type": "text/calendar; charset=utf-8",
            "content-disposition": `inline; filename="${file}"`,
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
