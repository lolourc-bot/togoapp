import { createServerFn } from "@tanstack/react-start";
import { withSession, assertInstitution , institutionOwnerId } from "@/lib/server-auth";
import { realInstitutionCounts } from "./institution-billing-counts";
import { MercadoPagoConfig, PreApproval } from "mercadopago";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { effectiveInstitutionTier, type InstitutionTierKey } from "@/lib/institution-billing-pricing";

function getMpClient(): MercadoPagoConfig {
  const accessToken = process.env["MERCADOPAGO_ACCESS_TOKEN"]; // TOGO como merchant propio
  if (!accessToken) throw new Error("MERCADOPAGO_ACCESS_TOKEN no configurada");
  return new MercadoPagoConfig({ accessToken });
}

/** What Mercado Pago charges: the tier price minus a discount given by a TOGO admin (/admin, institution_grants). */
async function chargeFor(institutionId: string, fullArs: number): Promise<number> {
  const { data } = await getSupabaseAdmin().from("institution_grants").select("discount_percent, discount_until").eq("institution_id", institutionId).maybeSingle();
  const pct = Number(data?.["discount_percent"] ?? 0);
  const until = data?.["discount_until"] as string | null | undefined;
  if (!pct || (until && until < new Date().toISOString().slice(0, 10))) return fullArs;
  return Math.max(1, Math.round(fullArs * (1 - Math.min(pct, 99) / 100)));
}

/** Brings an institution's Mercado Pago charge in line with its tier and discount. Server-only. */
export async function syncInstitutionMpAmountFor(institutionId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data: sub } = await admin.from("institution_subscriptions").select("*").eq("institution_id", institutionId).maybeSingle();
  if (!sub?.["mp_preapproval_id"]) return;
  const real = await realInstitutionCounts(admin, institutionId);
  const tier = effectiveInstitutionTier(real.mode, real.memberCount, real.coachCount, sub["selected_tier_key"] as string | null);
  const amount = await chargeFor(institutionId, tier.monthlyPriceArs);
  if (amount === Number(sub["charge_amount"])) return;
  await new PreApproval(getMpClient()).update({ id: sub["mp_preapproval_id"] as string, body: { auto_recurring: { transaction_amount: amount, currency_id: "ARS" } } });
  await admin.from("institution_subscriptions").update({
    member_count_at_sync: real.memberCount,
    coach_count_at_sync: real.coachCount,
    tier_key: tier.key,
    charge_amount: amount,
    monthly_price_usd: tier.monthlyPriceUsd,
    updated_at: new Date().toISOString(),
  }).eq("institution_id", institutionId);
}

/** tierKey opcional: la institución puede elegir un tramo más grande del que le exige su uso actual. */
export const startInstitutionMpSubscription = createServerFn({ method: "POST" })
  .middleware([withSession])
  .validator((data: { institutionId: string; ownerId: string; mode: "club" | "gym"; memberCount: number; coachCount: number; tierKey?: InstitutionTierKey }) => data)
  .handler(async ({ data, context }) => {
    await assertInstitution(context.userId, data.institutionId, "full");
    const admin = getSupabaseAdmin();
    const { data: authUser } = await admin.auth.admin.getUserById(await institutionOwnerId(data.institutionId));
    const email = authUser?.user?.email;
    if (!email) throw new Error("No se encontró el email del propietario de la institución");

    const real = await realInstitutionCounts(admin, data.institutionId);
    const tier = effectiveInstitutionTier(real.mode, real.memberCount, real.coachCount, data.tierKey ?? null);
    const amount = await chargeFor(data.institutionId, tier.monthlyPriceArs);
    const preapproval = new PreApproval(getMpClient());
    const result = await preapproval.create({
      body: {
        reason: "Suscripción TOGO — institución",
        external_reference: data.institutionId,
        payer_email: email,
        auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: amount, currency_id: "ARS" },
        back_url: `${process.env["APP_URL"]}/institucion?tab=Configuraci%C3%B3n&mp=success`,
      },
    });

    await admin.from("institution_subscriptions").upsert(
      {
        institution_id: data.institutionId,
        processor: "mercadopago",
        mp_preapproval_id: result.id,
        status: "incomplete",
        member_count_at_sync: real.memberCount,
        coach_count_at_sync: real.coachCount,
        tier_key: tier.key,
        selected_tier_key: data.tierKey ?? null,
        charge_currency: "ARS",
        charge_amount: amount,
        monthly_price_usd: tier.monthlyPriceUsd,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "institution_id" },
    );
    return { url: result.init_point };
  });

/** Sube de tramo si el uso real lo exige; nunca baja por debajo del tramo elegido manualmente. */
export const syncInstitutionMpAmount = createServerFn({ method: "POST" })
  .middleware([withSession])
  .validator((data: { institutionId: string; mode: "club" | "gym"; memberCount: number; coachCount: number }) => data)
  .handler(async ({ data, context }) => {
    void context; // signed-in users only
    await syncInstitutionMpAmountFor(data.institutionId);
  });

/** La institución elige explícitamente un tramo distinto (igual o más grande) ya con suscripción activa. */
export const changeInstitutionMpTier = createServerFn({ method: "POST" })
  .middleware([withSession])
  .validator((data: { institutionId: string; mode: "club" | "gym"; memberCount: number; coachCount: number; tierKey: InstitutionTierKey }) => data)
  .handler(async ({ data, context }) => {
    await assertInstitution(context.userId, data.institutionId, "full");
    const admin = getSupabaseAdmin();
    const { data: sub } = await admin.from("institution_subscriptions").select("*").eq("institution_id", data.institutionId).maybeSingle();
    if (!sub?.["mp_preapproval_id"]) throw new Error("No hay una suscripción de Mercado Pago activa");

    await admin.from("institution_subscriptions").update({ selected_tier_key: data.tierKey }).eq("institution_id", data.institutionId);
    const real = await realInstitutionCounts(admin, data.institutionId);
    const tier = effectiveInstitutionTier(real.mode, real.memberCount, real.coachCount, data.tierKey);
    const amount = await chargeFor(data.institutionId, tier.monthlyPriceArs);

    const preapproval = new PreApproval(getMpClient());
    await preapproval.update({ id: sub["mp_preapproval_id"] as string, body: { auto_recurring: { transaction_amount: amount, currency_id: "ARS" } } });

    await admin.from("institution_subscriptions").update({
      tier_key: tier.key,
      charge_amount: amount,
      monthly_price_usd: tier.monthlyPriceUsd,
      updated_at: new Date().toISOString(),
    }).eq("institution_id", data.institutionId);
  });

export const cancelInstitutionMpSubscription = createServerFn({ method: "POST" })
  .middleware([withSession])
  .validator((data: { institutionId: string }) => data)
  .handler(async ({ data, context }) => {
    await assertInstitution(context.userId, data.institutionId, "full");
    const admin = getSupabaseAdmin();
    const { data: sub } = await admin.from("institution_subscriptions").select("mp_preapproval_id").eq("institution_id", data.institutionId).maybeSingle();
    if (!sub?.["mp_preapproval_id"]) throw new Error("La institución no tiene una suscripción de Mercado Pago activa");
    const preapproval = new PreApproval(getMpClient());
    await preapproval.update({ id: sub["mp_preapproval_id"] as string, body: { status: "cancelled" } });
    await admin.from("institution_subscriptions").update({ status: "canceled", canceled_at: new Date().toISOString() }).eq("institution_id", data.institutionId);
  });
