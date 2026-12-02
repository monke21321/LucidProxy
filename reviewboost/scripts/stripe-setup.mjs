#!/usr/bin/env node
// Creates (or reuses) the three ReviewBoost subscription plans in Stripe and
// prints the environment variables to copy into .env.local / Vercel.
//
//   STRIPE_SECRET_KEY=sk_test_... npm run stripe:setup
//   STRIPE_SECRET_KEY=sk_test_... npm run stripe:setup -- --webhook-url https://yourdomain.com/api/stripe/webhook
//
// Safe to run more than once: prices are found again by their lookup key.
import Stripe from "stripe";

const PLANS = [
  { id: "starter", name: "ReviewBoost Starter", amount: 900, description: "1 business · QR code generation · Basic analytics" },
  { id: "pro", name: "ReviewBoost Pro", amount: 1900, description: "3 businesses · Advanced analytics · Custom QR codes" },
  { id: "business", name: "ReviewBoost Business", amount: 3900, description: "10 businesses · All Pro features · Multiple locations" },
];

const WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.trial_will_end",
];

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error("Set STRIPE_SECRET_KEY first, e.g.  STRIPE_SECRET_KEY=sk_test_... npm run stripe:setup");
  process.exit(1);
}

const webhookArg = process.argv.indexOf("--webhook-url");
const webhookUrl = webhookArg !== -1 ? process.argv[webhookArg + 1] : null;

const stripe = new Stripe(key);
const mode = key.startsWith("sk_live") || key.startsWith("rk_live") ? "LIVE" : "test";
console.log(`Setting up ReviewBoost plans in Stripe (${mode} mode)…\n`);

const env = {};
for (const plan of PLANS) {
  const lookupKey = `reviewboost_${plan.id}_monthly`;
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  let price = existing.data[0];

  if (price) {
    console.log(`✓ ${plan.name}: using existing price ${price.id}`);
  } else {
    const product = await stripe.products.create({
      name: plan.name,
      description: plan.description,
      metadata: { reviewboost_plan: plan.id },
    });
    price = await stripe.prices.create({
      product: product.id,
      currency: "usd",
      unit_amount: plan.amount,
      recurring: { interval: "month" },
      lookup_key: lookupKey,
      metadata: { reviewboost_plan: plan.id },
    });
    console.log(`+ ${plan.name}: created ${price.id} ($${plan.amount / 100}/month)`);
  }
  env[`STRIPE_PRICE_${plan.id.toUpperCase()}`] = price.id;
}

if (webhookUrl) {
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  const found = endpoints.data.find((e) => e.url === webhookUrl);
  if (found) {
    console.log(`\n✓ Webhook endpoint already exists for ${webhookUrl} (${found.id}).`);
    console.log("  Its signing secret is shown in the Stripe Dashboard → Developers → Webhooks.");
  } else {
    const endpoint = await stripe.webhookEndpoints.create({
      url: webhookUrl,
      enabled_events: WEBHOOK_EVENTS,
      description: "ReviewBoost subscription sync",
    });
    console.log(`\n+ Created webhook endpoint ${endpoint.id} for ${webhookUrl}`);
    env.STRIPE_WEBHOOK_SECRET = endpoint.secret;
  }
}

console.log("\nAdd these to your environment variables:\n");
for (const [name, value] of Object.entries(env)) console.log(`${name}=${value}`);
if (!webhookUrl) {
  console.log("\nNext: add a webhook endpoint pointing at https://<your-domain>/api/stripe/webhook");
  console.log(`(or rerun with --webhook-url) listening for:\n  ${WEBHOOK_EVENTS.join("\n  ")}`);
}
console.log("\nAlso save your Customer Portal settings once: Stripe Dashboard → Settings → Billing → Customer portal.");
