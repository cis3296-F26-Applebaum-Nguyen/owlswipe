import "server-only";

import Stripe from "stripe";

import { getServerEnv } from "@/lib/env/server";

let stripe: Stripe | undefined;

export function getStripeClient() {
  if (!stripe) {
    const env = getServerEnv();
    if (!/^sk_test_[A-Za-z0-9]+$/.test(env.STRIPE_SECRET_KEY)) {
      throw new Error("Configure a Stripe test secret key before starting payments");
    }
    stripe = new Stripe(env.STRIPE_SECRET_KEY, {
      appInfo: {
        name: "OwlSwipe",
      },
    });
  }

  return stripe;
}
