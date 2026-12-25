import { createFileRoute, Link } from "@tanstack/react-router";
import { CLUB_VISIBILITY, GYM_VISIBILITY, type RoleVisibility } from "@/lib/data-consent";
import { CONSUMER_CLAIMS_URL, LEGAL, MARKETPLACE_COMMISSION_PCT } from "@/lib/legal";
import { NativeBackButton } from "@/components/togo/NativeBackButton";

export const Route = createFileRoute("/legal")({
  head: () => ({
    meta: [
      { title: "Términos y Privacidad · TOGO" },
      { name: "description", content: "Términos y condiciones de uso, política de privacidad, arrepentimiento y baja de TOGO." },
    ],
  }),
  component: LegalPage,
});

const h2: React.CSSProperties = { fontSize: 20, fontWeight: 600, color: "#111827", marginTop: 40, marginBottom: 10, scrollMarginTop: 20 };
const h3: React.CSSProperties = { fontSize: 15, fontWeight: 600, color: "#111827", marginTop: 22, marginBottom: 6, scrollMarginTop: 20 };
const p: React.CSSProperties = { fontSize: 14, color: "#374151", lineHeight: 1.7, marginBottom: 10 };
const li: React.CSSProperties = { fontSize: 14, color: "#374151", lineHeight: 1.7, marginBottom: 6 };
const a: React.CSSProperties = { color: "#0272B7" };
const ul: React.CSSProperties = { paddingLeft: 20, margin: "0 0 10px" };

function RoleTable({ title, rows }: { title: string; rows: RoleVisibility[] }) {
  return (
    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, overflow: "hidden", marginTop: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", padding: "10px 14px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>{title}</div>
      {rows.map((r, i) => (
        <div key={r.role} style={{ padding: "10px 14px", borderTop: i ? "1px solid #F1F5F9" : 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{r.role}</div>
          <div style={{ fontSize: 13, color: "#475569", lineHeight: 1.6 }}>{r.sees}</div>
        </div>
      ))}
    </div>
  );
}

const Mail = () => <a href={`mailto:${LEGAL.email}`} style={a}>{LEGAL.email}</a>;

/** "Nombre, CUIT …, domicilio …" with whatever is filled in lib/legal.ts. */
const provider = () =>
  [LEGAL.name || "TOGO", LEGAL.cuit && `CUIT ${LEGAL.cuit}`, LEGAL.address && `con domicilio en ${LEGAL.address}`].filter(Boolean).join(", ");

const TOC: [string, string][] = [
  ["terminos", "Términos y condiciones"],
  ["arrepentimiento", "Arrepentimiento"],
  ["baja", "Baja de suscripciones"],
  ["marketplace", "Marketplace"],
  ["privacidad", "Política de privacidad"],
  ["instituciones", "Clubes y gimnasios"],
  ["derechos", "Tus derechos"],
];

function LegalPage() {
  return (
    <>
      <NativeBackButton history />
    <div style={{ minHeight: "100vh", background: "#F8FAFC" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "calc(40px + env(safe-area-inset-top)) 20px calc(80px + env(safe-area-inset-bottom))" }}>
        <Link to="/" style={{ fontSize: 13, color: "#0272B7", textDecoration: "none" }}>← Volver a TOGO</Link>
        <h1 style={{ fontSize: 28, fontWeight: 600, color: "#111827", marginTop: 16 }}>Términos y Privacidad</h1>
        <p style={{ ...p, color: "#64748B", marginTop: 6 }}>Última actualización: {LEGAL.updated}</p>

        <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "14px 16px", marginTop: 16 }}>
          <p style={{ ...p, marginBottom: 6 }}>
            TOGO es un servicio prestado por <strong>{provider()}</strong>. Contacto: <Mail />.
          </p>
          <div className="flex flex-wrap" style={{ gap: "6px 14px", fontSize: 13 }}>
            {TOC.map(([id, label]) => (
              <a key={id} href={`#${id}`} style={{ ...a, textDecoration: "none" }}>{label}</a>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap" style={{ gap: 10, marginTop: 14 }}>
          <Link to="/arrepentimiento" style={{ fontSize: 13, fontWeight: 600, color: "#111827", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: 10, padding: "8px 12px", textDecoration: "none" }}>Botón de arrepentimiento</Link>
          <Link to="/baja" style={{ fontSize: 13, fontWeight: 600, color: "#111827", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: 10, padding: "8px 12px", textDecoration: "none" }}>Botón de baja</Link>
          <a href={CONSUMER_CLAIMS_URL} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 600, color: "#111827", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: 10, padding: "8px 12px", textDecoration: "none" }}>Defensa del consumidor</a>
        </div>

        {/* ───────────────────────── TÉRMINOS ───────────────────────── */}
        <h2 id="terminos" style={h2}>Términos y condiciones de uso</h2>

        <h3 style={h3}>1. Quién presta el servicio</h3>
        <p style={p}>
          La plataforma TOGO (la "Plataforma"), disponible en togo-training.com y sus aplicaciones, es operada por {provider()} ("TOGO", "nosotros").
          Podés escribirnos a <Mail /> por cualquier consulta, reclamo o pedido.
        </p>

        <h3 style={h3}>2. Aceptación</h3>
        <p style={p}>
          Al crear una cuenta, ingresar o usar la Plataforma aceptás estos Términos y la Política de Privacidad. Si no estás de acuerdo, no la uses.
          Si usás TOGO en nombre de un club, gimnasio u otra organización, declarás que tenés facultades para obligarla, y la aceptación vale también para ella.
        </p>

        <h3 style={h3}>3. Qué es TOGO</h3>
        <p style={p}>TOGO es un software de planificación y seguimiento deportivo. Según tu cuenta, lo usás como:</p>
        <ul style={ul}>
          <li style={li}><strong>Coach:</strong> arma sesiones y programas, sigue a sus atletas y puede vender programas en el marketplace.</li>
          <li style={li}><strong>Institución</strong> (club o gimnasio): gestiona planteles, socios, clases, prácticas, cuotas y su staff.</li>
          <li style={li}><strong>Atleta, jugador o socio:</strong> recibe y registra sus entrenamientos, reserva clases y ve su progreso.</li>
        </ul>
        <p style={p}>
          TOGO provee la herramienta. La relación de entrenamiento, el servicio deportivo y las cuotas son entre cada atleta y su coach o institución,
          que son los responsables de esa relación.
        </p>

        <h3 style={h3}>4. Cuentas</h3>
        <ul style={ul}>
          <li style={li}>Tenés que tener 18 años o más, o usar la Plataforma con autorización de tu madre, padre o tutor (ver "Menores de edad").</li>
          <li style={li}>Los datos que cargues tienen que ser verdaderos. Sos responsable de cuidar tu contraseña y de lo que se haga desde tu cuenta.</li>
          <li style={li}>Un coach o institución solo puede cargar datos de personas con las que tiene una relación real de entrenamiento o membresía, y debe contar con su autorización.</li>
          <li style={li}>Si detectás un uso no autorizado de tu cuenta, avisanos enseguida a <Mail />.</li>
        </ul>

        <h3 style={h3}>5. Planes pagos de TOGO</h3>
        <ul style={ul}>
          <li style={li}>Coaches e instituciones pueden contratar planes mensuales. El precio, la moneda y lo que incluye cada plan se informan antes de contratar, con impuestos incluidos cuando corresponda.</li>
          <li style={li}>Los pagos se procesan con Mercado Pago o Stripe. TOGO no ve ni guarda los datos completos de tu tarjeta.</li>
          <li style={li}>La suscripción se renueva automáticamente cada mes y se debita del medio de pago que autorizaste, hasta que la des de baja.</li>
          <li style={li}>Si cambiamos el precio de un plan, te avisamos con al menos 30 días de anticipación, por mail o dentro de la Plataforma. Si no estás de acuerdo, podés dar de baja antes de que entre en vigencia, sin costo.</li>
          <li style={li}>Si un cobro es rechazado, podemos reintentarlo y, si sigue sin pagarse, limitar las funciones pagas hasta que se regularice.</li>
          <li style={li}>Al cambiar a un plan más chico, puede que tengas que reducir la cantidad de atletas o socios activos para ajustarte al nuevo límite.</li>
        </ul>

        <h3 id="arrepentimiento" style={h3}>6. Derecho de arrepentimiento</h3>
        <p style={p}>
          Si sos consumidor, podés revocar la contratación de un plan o la compra de un programa dentro de los <strong>10 días corridos</strong> desde
          que contrataste, sin dar explicaciones y sin costo (art. 34 de la Ley 24.240 y art. 1110 del Código Civil y Comercial). Hacelo desde
          el <Link to="/arrepentimiento" style={a}>Botón de arrepentimiento</Link>, sin necesidad de ingresar a tu cuenta, o escribiendo a <Mail />.
          Te enviamos un código de trámite dentro de las 24 horas y te devolvemos el total pagado por el mismo medio de pago.
        </p>

        <h3 id="baja" style={h3}>7. Baja de suscripciones</h3>
        <p style={p}>
          Podés dar de baja tu plan en cualquier momento, por el mismo medio en que lo contrataste: desde Configuración → Suscripción (coaches y
          clubes o gimnasios), o desde el <Link to="/baja" style={a}>Botón de baja</Link>. La baja frena los próximos
          cobros; conservás el acceso pago hasta el final del período que ya abonaste. No se cobran cargos por dar de baja.
        </p>

        <h3 id="marketplace" style={h3}>8. Marketplace de programas</h3>
        <ul style={ul}>
          <li style={li}>En el marketplace, cada coach publica y vende sus propios programas. <strong>El vendedor es el coach</strong>; TOGO actúa como intermediario que provee la vidriera y el cobro.</li>
          <li style={li}>TOGO cobra una comisión del <strong>{MARKETPLACE_COMMISSION_PCT}%</strong> del precio de cada venta. El coach recibe el resto, menos los cargos del procesador de pagos (Mercado Pago o Stripe), en la cuenta de cobro que conectó.</li>
          <li style={li}>El coach es responsable de la descripción, el contenido y la calidad del programa, de cumplir lo que ofrece, y de sus obligaciones fiscales, incluida la facturación al comprador. TOGO factura su comisión al coach.</li>
          <li style={li}>El comprador tiene derecho de arrepentimiento según el punto 6. Si corresponde un reembolso, se devuelve el total y la comisión de TOGO se revierte.</li>
          <li style={li}>Los reclamos sobre un programa se dirigen primero al coach por el chat de la Plataforma; si no se resuelven, escribinos a <Mail /> y mediamos.</li>
          <li style={li}>TOGO puede despublicar programas que incumplan estos Términos o generen reclamos reiterados.</li>
        </ul>

        <h3 style={h3}>9. Cuotas de clubes y gimnasios</h3>
        <p style={p}>
          Cuando un club o gimnasio cobra cuotas a sus socios a través de TOGO, el cobro se hace en la cuenta de Mercado Pago o Stripe de la
          institución y el dinero va directamente a ella. TOGO no cobra comisión sobre esas cuotas ni interviene en el precio, los aumentos o
          los reintegros, que son responsabilidad de la institución. Los reclamos por cuotas se dirigen a la institución.
        </p>

        <h3 style={h3}>10. Contenido y propiedad intelectual</h3>
        <ul style={ul}>
          <li style={li}>El software, la marca TOGO, el logo y el diseño de la Plataforma pertenecen a TOGO. No podés copiarlos, revenderlos ni hacer ingeniería inversa.</li>
          <li style={li}>Lo que cargás (sesiones, programas, videos, textos, fotos) sigue siendo tuyo. Nos das una licencia no exclusiva y gratuita para guardarlo, mostrarlo y procesarlo solo para prestarte el servicio, y, si lo publicás en el marketplace, para mostrarlo a posibles compradores.</li>
          <li style={li}>Declarás que tenés los derechos sobre lo que cargás. Si alguien considera que un contenido infringe sus derechos, puede escribirnos a <Mail /> y lo revisamos.</li>
          <li style={li}>Quien compra un programa obtiene una licencia personal para usarlo; no puede revenderlo ni distribuirlo.</li>
        </ul>

        <h3 style={h3}>11. Salud y actividad física</h3>
        <p style={p}>
          La actividad física implica riesgos. Antes de empezar o cambiar un plan de entrenamiento, consultá a un médico y contá con el apto físico
          que exija la normativa de tu jurisdicción. TOGO no presta servicios médicos ni de entrenamiento: los programas los arman coaches e
          instituciones, que son responsables de su adecuación y seguridad, y la información de lesiones y nutrición la cargan los profesionales
          de cada institución. Nada en la Plataforma reemplaza la consulta con un profesional de la salud. Ante dolor o malestar, detené la actividad.
        </p>

        <h3 style={h3}>12. Toguito (asistente con inteligencia artificial)</h3>
        <p style={p}>
          Toguito genera sugerencias automáticas para planificar más rápido. Puede equivocarse: el coach o la institución deben revisar y validar
          cada sesión antes de asignarla. Las respuestas de Toguito no son consejo médico ni profesional.
        </p>

        <h3 style={h3}>13. Integraciones de terceros</h3>
        <p style={p}>
          Podés conectar servicios externos como Strava, Google Calendar, Mercado Pago, Stripe o WhatsApp. Su uso se rige por sus propios términos.
          TOGO no es responsable por su funcionamiento, pero solo usa los datos que te pedimos autorizar y para lo que se indica en la Política de Privacidad.
        </p>

        <h3 style={h3}>14. Uso aceptable</h3>
        <p style={p}>No está permitido:</p>
        <ul style={ul}>
          <li style={li}>usar la Plataforma para actividades ilegales, fraudes o para suplantar a otra persona;</li>
          <li style={li}>cargar contenido ofensivo, discriminatorio, que infrinja derechos de terceros o datos de personas sin su autorización;</li>
          <li style={li}>intentar acceder a cuentas o datos ajenos, vulnerar la seguridad o sobrecargar el servicio;</li>
          <li style={li}>extraer datos de forma automatizada o revender el acceso a la Plataforma.</li>
        </ul>

        <h3 style={h3}>15. Suspensión y eliminación de la cuenta</h3>
        <p style={p}>
          Podés eliminar tu cuenta cuando quieras desde Perfil → Eliminar cuenta, o pidiéndolo a <Mail />. Podemos suspender o cerrar cuentas que
          incumplan estos Términos, avisándote el motivo salvo que la ley o la seguridad lo impidan. Si cerramos tu cuenta sin que hayas incumplido
          nada, te devolvemos la parte proporcional del período pago que no usaste.
        </p>

        <h3 style={h3}>16. Disponibilidad y responsabilidad</h3>
        <p style={p}>
          Trabajamos para que TOGO funcione siempre, pero puede haber interrupciones por mantenimiento, fallas de proveedores o causas ajenas.
          En la medida en que la ley lo permita, TOGO no responde por daños indirectos ni por decisiones de entrenamiento tomadas por coaches,
          instituciones o atletas. Nada de esto limita los derechos que te da la Ley 24.240 de Defensa del Consumidor.
        </p>

        <h3 style={h3}>17. Cambios a estos Términos</h3>
        <p style={p}>
          Podemos actualizar estos Términos. Si el cambio es importante, te avisamos dentro de la Plataforma o por mail al menos 15 días antes de
          que entre en vigencia. Si no estás de acuerdo, podés dar de baja tu cuenta y tu plan sin costo.
        </p>

        <h3 style={h3}>18. Ley aplicable y reclamos</h3>
        <p style={p}>
          Estos Términos se rigen por las leyes de la República Argentina. Si sos consumidor, son competentes los tribunales de tu domicilio.
          {LEGAL.courts ? ` Para coaches e instituciones que usan TOGO en su actividad profesional, son competentes los tribunales ordinarios de ${LEGAL.courts}.` : ""}
        </p>
        <p style={p}>
          Podés hacer reclamos a <Mail />. Si sos consumidor, también podés hacerlos ante la autoridad de aplicación, en la{" "}
          <a href={CONSUMER_CLAIMS_URL} target="_blank" rel="noreferrer" style={a}>Ventanilla Única Federal de Defensa del Consumidor</a>.
        </p>

        {/* ───────────────────────── ELIMINAR CUENTA (link de Google Play) ───────────────────────── */}
        <h2 id="eliminar-cuenta" style={h2}>Cómo eliminar tu cuenta de TOGO</h2>
        <p style={p}>Podés eliminar tu cuenta de TOGO y sus datos cuando quieras, de dos formas:</p>
        <p style={p}>
          <strong>1. Desde la app o la web.</strong> Ingresá a TOGO con tu cuenta y andá a: atletas y socios, <em>Perfil → Eliminar cuenta</em>;
          coaches, <em>Configuración → Eliminar mi cuenta</em> (en el celular, <em>Perfil → Eliminar mi cuenta</em>); clubes y gimnasios,
          <em> Configuración → Eliminar mi cuenta</em>. Confirmá y la cuenta se elimina en el momento.
        </p>
        <p style={p}>
          <strong>2. Por mail.</strong> Si no podés entrar, escribinos a <Mail /> desde el mail de tu cuenta con el asunto “Eliminar mi cuenta de
          TOGO”. La eliminamos dentro de los 7 días y te avisamos.
        </p>
        <p style={p}>
          <strong>Qué se borra:</strong> tu perfil (nombre, mail, teléfono, foto), tus sesiones y registros de entrenamiento, check-ins de
          bienestar, mensajes y comentarios, videos y fotos que subiste, y los tokens de notificaciones del celular.
        </p>
        <p style={p}>
          <strong>Qué se conserva y por cuánto:</strong> los registros de pagos y facturación, durante el plazo que exige la ley fiscal. Las
          copias de seguridad se borran solas en un máximo de 30 días. Si sos coach, los programas que compraron otros usuarios siguen
          disponibles para ellos, sin tus datos personales.
        </p>

        {/* ───────────────────────── PRIVACIDAD ───────────────────────── */}
        <h2 id="privacidad" style={h2}>Política de privacidad</h2>

        <h3 style={h3}>1. Responsable</h3>
        <p style={p}>
          El responsable de las bases de datos de TOGO es {provider()}. Para todo lo relacionado con tus datos personales, escribinos a <Mail />.
          Cuando entrenás en un club o gimnasio, esa institución es responsable de los datos que carga sobre vos, y TOGO actúa como encargado del
          tratamiento (ver "Clubes y gimnasios").
        </p>

        <h3 style={h3}>2. Qué datos tratamos</h3>
        <ul style={ul}>
          <li style={li}><strong>De cuenta:</strong> nombre, mail, teléfono si lo cargás, foto, tipo de cuenta y contraseña (guardada cifrada).</li>
          <li style={li}><strong>De perfil y entrenamiento:</strong> fecha de nacimiento, peso, altura, objetivos, sesiones, series, cargas, marcas, asistencia, partidos y minutos jugados.</li>
          <li style={li}><strong>De salud (datos sensibles):</strong> bienestar diario (sueño, energía, dolor), lesiones y su evolución, mediciones corporales y pautas de nutrición.</li>
          <li style={li}><strong>De pagos:</strong> plan contratado, montos, fechas y estado de cada cobro. Los datos de tarjeta los procesan Mercado Pago o Stripe; TOGO no los recibe.</li>
          <li style={li}><strong>De integraciones:</strong> actividades de Strava, eventos de Google Calendar o datos de WhatsApp, solo si las conectás.</li>
          <li style={li}><strong>De mensajes:</strong> lo que escribís en el chat con tu coach, tu equipo o tu institución.</li>
          <li style={li}><strong>Técnicos:</strong> dirección IP, dispositivo, navegador y registros de uso necesarios para la seguridad y el funcionamiento.</li>
        </ul>

        <h3 style={h3}>3. Para qué los usamos</h3>
        <ul style={ul}>
          <li style={li}>Prestarte el servicio: mostrar sesiones, calcular progreso, gestionar reservas, equipos y cuotas.</li>
          <li style={li}>Procesar pagos, facturar y cumplir obligaciones legales y fiscales.</li>
          <li style={li}>Enviarte avisos del servicio (sesiones, prácticas, pagos) según tus preferencias de notificación.</li>
          <li style={li}>Dar soporte, prevenir fraudes y proteger la seguridad de la Plataforma.</li>
          <li style={li}>Mejorar TOGO con estadísticas de uso agregadas, que no te identifican.</li>
        </ul>
        <p style={p}>No vendemos tus datos ni los usamos para publicidad de terceros.</p>

        <h3 style={h3}>4. Datos de salud</h3>
        <p style={p}>
          Los datos de salud son datos sensibles según la Ley 25.326. Solo los tratamos con tu consentimiento expreso, que te pedimos la primera
          vez que entrás a una institución, y guardamos la fecha y la versión de lo que aceptaste. Nadie está obligado a proporcionar datos sensibles:
          podés no cargarlos o retirar tu consentimiento, aunque eso puede impedir que tu coach o institución hagan el seguimiento.
        </p>

        <h3 style={h3}>5. Con quién los compartimos</h3>
        <p style={p}>Solo con quien necesita verlos para prestarte el servicio:</p>
        <ul style={ul}>
          <li style={li}><strong>Tu coach o institución</strong>, según los permisos de cada rol (ver "Clubes y gimnasios").</li>
          <li style={li}><strong>Proveedores que hacen funcionar TOGO:</strong> Supabase (base de datos y autenticación), Hostinger (servidores), Mercado Pago y Stripe (pagos), Anthropic (el modelo de IA de Toguito), y Strava, Google y Meta/WhatsApp solo si activás esas integraciones.</li>
          <li style={li}><strong>Autoridades</strong>, cuando una ley u orden judicial lo exija.</li>
        </ul>
        <p style={p}>
          Algunos de estos proveedores guardan datos en servidores fuera de Argentina, principalmente en Estados Unidos. Elegimos proveedores
          con niveles de seguridad adecuados y que se comprometen a usar los datos solo para prestarnos el servicio, conforme al art. 12 de la
          Ley 25.326. Al aceptar esta política, consentís esa transferencia.
        </p>

        <h3 style={h3}>6. Inteligencia artificial</h3>
        <p style={p}>
          Cuando usás Toguito, enviamos a Anthropic lo que escribís y los datos necesarios para responder (por ejemplo, el historial de
          entrenamiento del atleta sobre el que preguntás). Según sus condiciones comerciales, Anthropic no usa esos datos para entrenar sus modelos.
        </p>

        <h3 style={h3}>7. Google y Strava</h3>
        <p style={p}>
          Si conectás Google Calendar, usamos tu acceso solo para crear y actualizar en tu calendario los eventos de tus sesiones y clases. El uso
          y la transferencia de la información recibida de las APIs de Google cumple con la{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer" style={a}>Política de datos de usuario de los servicios de API de Google</a>,
          incluidos los requisitos de uso limitado. Si conectás Strava, importamos tus actividades para registrar tus sesiones de campo y mostrárselas
          a tu coach. Podés desconectar cualquiera de las dos desde tu perfil, y dejamos de acceder a ellas.
        </p>

        <h3 id="instituciones" style={h3}>8. Clubes y gimnasios</h3>
        <p style={p}>
          Cuando un club o gimnasio te suma a TOGO, la institución es la <strong>responsable</strong> de tus datos y TOGO actúa como{" "}
          <strong>encargado del tratamiento</strong>: guardamos y mostramos los datos solo a las personas que la institución habilitó, según su rol.
          La primera vez que entrás te pedimos que aceptes de forma expresa quién ve tus datos de salud. Esto es lo que puede ver cada rol:
        </p>
        <RoleTable title="Clubes" rows={CLUB_VISIBILITY} />
        <RoleTable title="Gimnasios" rows={GYM_VISIBILITY} />
        <ul style={{ ...ul, marginTop: 10 }}>
          <li style={li}>Siempre ves todo lo tuyo.</li>
          <li style={li}>Nadie de otra institución ni otros atletas ven tus datos, salvo tu nombre y foto para tus compañeros de equipo.</li>
          <li style={li}>Los datos de salud los cargan profesionales de la institución (cuerpo médico y nutricionistas), que deben guardar el secreto profesional.</li>
          <li style={li}>Si cambiamos qué ve cada rol, te lo vamos a volver a mostrar para que lo aceptes.</li>
          <li style={li}>La institución se compromete a cargar solo datos de personas vinculadas a ella, con su autorización, y a usarlos solo para la actividad deportiva.</li>
        </ul>

        <h3 style={h3}>9. Seguridad</h3>
        <p style={p}>
          Usamos conexiones cifradas (HTTPS), contraseñas cifradas y reglas de acceso en la base de datos para que cada persona vea solo lo que
          le corresponde. Ningún sistema es 100% seguro: si ocurre un incidente que afecte tus datos, te vamos a avisar y vamos a informar a la
          autoridad cuando corresponda.
        </p>

        <h3 style={h3}>10. Cuánto tiempo los guardamos</h3>
        <p style={p}>
          Mientras tu cuenta esté activa. Si la eliminás, borramos o anonimizamos tus datos en un plazo de 30 días, salvo lo que debamos conservar
          por obligación legal (por ejemplo, los registros de pagos y facturación, durante los plazos que fija la ley fiscal). Las copias de
          seguridad se eliminan en sus ciclos normales.
        </p>

        <h3 style={h3}>11. Cookies y almacenamiento local</h3>
        <p style={p}>
          Usamos cookies y almacenamiento del navegador solo para mantener tu sesión iniciada y recordar preferencias. No usamos cookies de
          publicidad ni de rastreo de terceros.
        </p>

        <h3 style={h3}>12. Menores de edad</h3>
        <p style={p}>
          Los menores de 18 años pueden usar TOGO solo con autorización de su madre, padre o tutor. Cuando un club o gimnasio suma a un menor, la
          institución es responsable de contar con esa autorización. Si sos madre, padre o tutor y querés acceder a los datos de un menor a tu
          cargo, corregirlos o borrarlos, escribinos a <Mail />.
        </p>

        <h3 id="derechos" style={h3}>13. Tus derechos</h3>
        <p style={p}>
          Podés pedir <strong>acceso</strong> a tus datos, su <strong>rectificación</strong>, <strong>actualización</strong> o{" "}
          <strong>supresión</strong>, y retirar tu consentimiento, escribiendo a <Mail /> desde el mail de tu cuenta. Respondemos los pedidos de
          acceso dentro de los 10 días corridos y los de rectificación o supresión dentro de los 5 días hábiles, como indica la Ley 25.326. También
          podés eliminar tu cuenta directamente desde Perfil.
        </p>
        <p style={{ ...p, fontSize: 13, color: "#475569", background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 10, padding: "12px 14px" }}>
          El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no
          inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la
          Ley N° 25.326. La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la
          atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las
          normas vigentes en materia de protección de datos personales.
        </p>

        <h3 style={h3}>14. Cambios a esta política</h3>
        <p style={p}>Si hacemos cambios importantes, te avisamos dentro de la Plataforma o por mail antes de que entren en vigencia.</p>

        <h3 style={h3}>15. Contacto</h3>
        <p style={p}>Para cualquier consulta sobre estos Términos o tus datos personales, escribinos a <Mail />.</p>
      </div>
    </div>
    </>
  );
}
