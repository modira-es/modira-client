import { TRPCError } from "@trpc/server";
import Stripe from "stripe";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { z } from "zod";
import { supabase } from "../lib/supabase";

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

const configuredAppOrigin = (() => {
  try {
    return new URL(process.env.APP_URL || "https://modira.es").origin;
  } catch {
    return "https://modira.es";
  }
})();

// AUDITORÍA V-08:
//
// localhost solo se acepta como origen de redirección en desarrollo.
// En producción el conjunto se limita al dominio real de la
// aplicación, impidiendo redirects hacia entornos locales.
const allowedRedirectOrigins = new Set(
  process.env.NODE_ENV === "production"
    ? [
        configuredAppOrigin,
        "https://modira.es",
        "https://www.modira.es",
      ]
    : [
        configuredAppOrigin,
        "https://modira.es",
        "https://www.modira.es",
        "http://localhost:3000",
      ]
);

function isAllowedRedirectUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && allowedRedirectOrigins.has(url.origin)
      || url.protocol === "http:" && url.hostname === "localhost" && allowedRedirectOrigins.has(url.origin);
  } catch {
    return false;
  }
}

export const stripeRouter = router({
  // Get all active products and prices
  getProducts: publicProcedure.query(async () => {
    const { data: products, error: productsError } = await supabase
      .from("stripe_products")
      .select("*")
      .eq("active", true);

    if (productsError) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Error fetching products" });

    const productsWithPrices = await Promise.all(
      (products || []).map(async (product) => {
        const { data: prices, error: pricesError } = await supabase
          .from("stripe_prices")
          .select("*")
          .eq("stripe_product_id", product.stripe_product_id);
        
        if (pricesError) console.error("Error fetching prices for product", product.id, pricesError);
        return { 
          ...product, 
          stripeProductId: product.stripe_product_id, // Map for frontend compatibility
          prices: (prices || []).map(p => ({ ...p, stripePriceId: p.stripe_price_id })) 
        };
      })
    );

    return productsWithPrices;
  }),

  // Create checkout session
  createCheckoutSession: protectedProcedure
    .input(
      z.object({
        priceId: z.string().regex(/^price_[A-Za-z0-9]{1,255}$/),
        successUrl: z.string().url(),
        cancelUrl: z.string().url(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!stripe) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Stripe not configured" });
      if (!isAllowedRedirectUrl(input.successUrl) || !isAllowedRedirectUrl(input.cancelUrl)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "URL de redirección no permitida" });
      }

      // AUDITORÍA C-07: solo se admiten precios del catálogo publicado
      // (stripe_prices.active = true cuyo stripe_products también está
      // activo, el mismo criterio que getProducts). Un priceId que no
      // esté en ese catálogo se rechaza aunque exista en Stripe.
      // Endpoint legado: ningún componente del portal lo invoca; el cobro
      // real va por las Edge Functions create-checkout-session y
      // maintenance-stripe.
      const { data: priceDetails, error: priceError } = await ctx.supabase
        .from("stripe_prices")
        .select("stripe_price_id, stripe_product_id, interval, active")
        .eq("stripe_price_id", input.priceId)
        .eq("active", true)
        .maybeSingle();

      if (priceError || !priceDetails) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Price not found" });
      }

      const { data: productDetails, error: productError } = await ctx.supabase
        .from("stripe_products")
        .select("stripe_product_id")
        .eq("stripe_product_id", priceDetails.stripe_product_id)
        .eq("active", true)
        .maybeSingle();

      if (productError || !productDetails) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Price not found" });
      }

      const price = priceDetails;

      try {
        const session = await stripe!.checkout.sessions.create({
          payment_method_types: ["card"],
          line_items: [
            {
              price: input.priceId,
              quantity: 1,
            },
          ],
          mode: price.interval ? "subscription" : "payment",
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
          client_reference_id: ctx.user.id,
          // Note: In Supabase, email is in auth.users, not profiles. 
          // We might need to fetch it or pass it from frontend.
          metadata: {
            userId: ctx.user.id,
          },
        });

        return { sessionId: session.id, url: session.url };
      } catch (error) {
        console.error("Stripe checkout error:", error);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create checkout session" });
      }
    }),

  // ============================================================
  // AUDITORÍA V-06:
  //
  // createQuotationCheckoutSession se ha ELIMINADO.
  //
  // Era una segunda vía de cobro de presupuestos sin webhook de
  // conciliación ni validación fiscal equivalente a la de facturas
  // (importe_a_pagar + register_stripe_invoice_payment). Mantener
  // dos caminos de pago divergentes introduce riesgo de pagos sin
  // registrar. El cobro debe realizarse exclusivamente mediante
  // facturas a través de la Edge Function create-checkout-session,
  // cuya cadena de validación fue verificada en la auditoría.
  // ============================================================

  // Get user subscriptions
  getUserSubscriptions: protectedProcedure.query(async ({ ctx }) => {
    const { data: subs, error: subsError } = await ctx.supabase
      .from("user_subscriptions")
      .select("*")
      .eq("user_id", ctx.user.id);

    if (subsError) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Error fetching subscriptions" });
    
    const subsWithDetails = await Promise.all(
      (subs || []).map(async (sub) => {
        const { data: price } = await supabase
          .from("stripe_prices")
          .select("*")
          .eq("stripe_price_id", sub.stripe_price_id)
          .single();
        
        const product = price ? await supabase
          .from("stripe_products")
          .select("*")
          .eq("stripe_product_id", price.stripe_product_id)
          .single() : { data: null };

        return {
          ...sub,
          stripeSubscriptionId: sub.stripe_subscription_id,
          stripePriceId: sub.stripe_price_id,
          currentPeriodStart: sub.current_period_start,
          currentPeriodEnd: sub.current_period_end,
          canceledAt: sub.canceled_at,
          createdAt: sub.created_at,
          updatedAt: sub.updated_at,
          price: price ? { ...price, stripePriceId: price.stripe_price_id } : null,
          product: product.data ? { ...product.data, stripeProductId: product.data.stripe_product_id } : null,
        };
      })
    );

    return subsWithDetails;
  }),

  // Get user payments/invoices
  getUserPayments: protectedProcedure.query(async ({ ctx }) => {
    let query = ctx.supabase
      .from("payments")
      .select("*");
    
    if (ctx.user.companyId) {
      query = query.eq("company_id", ctx.user.companyId);
    } else {
      query = query.eq("user_id", ctx.user.id);
    }

    const { data: userPayments, error } = await query;
    if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Error fetching payments" });

    return (userPayments || []).map(p => ({
      ...p,
      userId: p.user_id,
      companyId: p.company_id,
      stripeInvoiceId: p.stripe_invoice_id,
      stripePaymentIntentId: p.stripe_payment_intent_id,
      paidAt: p.paid_at,
      dueDate: p.due_date,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));
  }),

  getUserInvoices: protectedProcedure.query(async ({ ctx }) => {
    let query = ctx.supabase
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false });
    
    if (ctx.user.companyId) {
      query = query.eq("company_id", ctx.user.companyId);
    } else {
      query = query.eq("user_id", ctx.user.id);
    }

    const { data: invoices, error } = await query;
    if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Error fetching invoices" });

    return (invoices || []).map((payment) => ({
      id: payment.id,
      invoiceNumber: payment.stripe_invoice_id,
      companyId: payment.company_id,
      companyName: null,
      clientId: payment.user_id,
      clientName: null,
      projectId: null,
      projectName: null,
      status: payment.status,
      issueDate: payment.created_at,
      dueDate: payment.due_date,
      subtotal: null,
      tax: null,
      discount: null,
      total: payment.amount,
      currency: payment.currency,
      pdfUrl: null,
      stripeInvoiceId: payment.stripe_invoice_id,
      createdAt: payment.created_at,
      updatedAt: payment.updated_at,
    }));
  }),

  // Cancel subscription
  cancelSubscription: protectedProcedure
    .input(z.object({ subscriptionId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!stripe) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Stripe not configured" });

      // Verify subscription belongs to user
      const { data: sub, error: subError } = await ctx.supabase
        .from("user_subscriptions")
        .select("*")
        .eq("stripe_subscription_id", input.subscriptionId)
        .single();

      if (subError || !sub || sub.user_id !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Subscription not found" });
      }

      try {
        const canceled = await stripe!.subscriptions.update(input.subscriptionId, {
          cancel_at_period_end: true,
        });

        // AUDITORÍA C-08: authenticated solo tiene SELECT sobre
        // user_subscriptions; el UPDATE con la sesión del usuario fallaba
        // y el error se descartaba. No se escribe en la BD desde aquí.
        // La sincronización debe hacerla un proceso con service_role
        // (hoy ningún webhook mantiene user_subscriptions; tabla vacía).
        return {
          success: true,
          status: canceled.status,
          cancelAtPeriodEnd: canceled.cancel_at_period_end,
        };
      } catch (error) {
        console.error("Stripe cancel error:", error);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to cancel subscription" });
      }
    }),

  // Get payment details
  getPaymentDetails: protectedProcedure
    .input(z.object({ paymentId: z.string() }))
    .query(async ({ ctx, input }) => {
      const { data: payment, error } = await ctx.supabase
        .from("payments")
        .select("*")
        .eq("stripe_invoice_id", input.paymentId)
        .single();

      if (error || !payment) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Payment not found" });
      }

      // Check access: either by company or by user
      const hasAccess = ctx.user.companyId 
        ? payment.company_id === ctx.user.companyId 
        : payment.user_id === ctx.user.id;

      if (!hasAccess) {
        throw new TRPCError({ code: "FORBIDDEN", message: "No tienes permiso para ver este pago" });
      }

      return {
        ...payment,
        userId: payment.user_id,
        companyId: payment.company_id,
        stripeInvoiceId: payment.stripe_invoice_id,
        stripePaymentIntentId: payment.stripe_payment_intent_id,
        paidAt: payment.paid_at,
        dueDate: payment.due_date,
        createdAt: payment.created_at,
        updatedAt: payment.updated_at,
      };
    }),
});
