"use client";

import { CircleCheck, Clock, Sunrise, Utensils } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useActionState, useId, useState } from "react";

import { createListing } from "@/app/(dashboard)/listings/new/actions";
import { ListingCard, swipeStyles } from "@/components/marketplace/listing-card";
import { Button } from "@/components/ui/button";
import {
  type CreateListingState,
  campusDateTime,
  DEFAULT_WINDOW_MINUTES,
  endTimeOptions,
  listingDays,
  maxPriceInCents,
  parsePriceToCents,
  priceProblem,
  startTimeOptions,
} from "@/lib/listings";
import {
  BREAKFAST_END,
  BREAKFAST_SWIPE_VALUE_IN_CENTS,
  formatClock,
  formatPickupWindow,
  type MarketplaceListing,
  PICKUP_DAY_END,
  PICKUP_LEAD_MINUTES,
  parseTimeParam,
  toTimeParam,
} from "@/lib/marketplace";
import type { Restaurant } from "@/lib/restaurants";
import { cn, formatCents } from "@/lib/utils";

type Props = {
  restaurant: Restaurant;
  /** Server time when the page was rendered, so server and browser show the same options. */
  now: string;
};

const selectClass =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

const initialState: CreateListingState = { status: "idle" };

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
      <legend className="sr-only">{title}</legend>
      <h2 aria-hidden="true" className="flex items-center gap-2 font-semibold">
        <span className="grid size-6 place-items-center rounded-full bg-primary/20 text-xs text-primary">{step}</span>
        {title}
      </h2>
      {children}
    </fieldset>
  );
}

function FieldError({ children }: { children?: string }) {
  return children ? <p className="text-sm text-rose-300">{children}</p> : null;
}

export function NewListingForm({ restaurant, now: renderedAt }: Props) {
  const now = new Date(renderedAt);
  const [state, formAction, pending] = useActionState(createListing, initialState);
  const priceId = useId();

  // Today drops out once it's too late for a buyer to book anything.
  const days = listingDays(now).filter((day) => startTimeOptions(day.value, now).length > 0);
  const [chosenDay, setDay] = useState(days[0]?.value);
  const [chosenFrom, setFrom] = useState<number>();
  const [chosenUntil, setUntil] = useState<number>();
  const [price, setPrice] = useState("");
  const [swipeCount, setSwipeCount] = useState<1 | 2>(1);

  // Each choice falls back to the first valid option when an earlier choice rules it out.
  const day = days.find((option) => option.value === chosenDay)?.value ?? days[0]!.value;
  const fromOptions = startTimeOptions(day, now);
  const from = chosenFrom !== undefined && fromOptions.includes(chosenFrom) ? chosenFrom : fromOptions[0]!;
  const untilOptions = endTimeOptions(day, from, now);
  const until =
    chosenUntil !== undefined && untilOptions.includes(chosenUntil)
      ? chosenUntil
      : (untilOptions.find((option) => option >= from + DEFAULT_WINDOW_MINUTES) ?? untilOptions.at(-1) ?? PICKUP_DAY_END);

  const priceInCents = parsePriceToCents(price);
  const priceError = price.trim() ? priceProblem(price, swipeCount) : undefined;
  const canSubmit = priceInCents !== undefined && !priceError && !pending;
  const serverErrors = state.status === "error" ? state.errors : {};
  const style = swipeStyles[swipeCount];

  const preview: MarketplaceListing = {
    id: "preview",
    restaurantSlug: restaurant.slug,
    swipeCount,
    totalPriceInCents: priceInCents ?? 0,
    availableFrom: campusDateTime(day, from).toISOString(),
    availableUntil: campusDateTime(day, until).toISOString(),
  };

  if (state.status === "success") {
    return (
      <div className="space-y-4 rounded-xl bg-emerald-500/10 p-5 ring-1 ring-emerald-200 dark:ring-emerald-400/30">
        <p className="flex items-center gap-2 text-lg font-semibold">
          <CircleCheck aria-hidden="true" className="size-5 text-emerald-300" />
          Your listing is live
        </p>
        <ul>
          <ListingCard listing={state.listing} now={now} showBuyButton={false} />
        </ul>
        <p className="text-sm text-foreground">
          Students can see it on the marketplace now.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild >
            <Link href="/listings/new">Sell another swipe</Link>
          </Button>
          <Button
            asChild
            className="bg-transparent"
            variant="outline"
          >
            <Link href={`/marketplace/${restaurant.slug}`}>See {restaurant.name} listings</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <input name="restaurant" type="hidden" value={restaurant.slug} />

      <div className="space-y-4">
        <Section step={1} title="When can you place the order?">
          <p className="text-sm text-muted-foreground">
            Buyers pick a 15-minute pickup slot inside your window, at least {PICKUP_LEAD_MINUTES} minutes ahead. Be
            ready to order on GrubHub any time in it.
          </p>

          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Day">
            {days.map((option) => (
              <label
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-2 text-sm ring-1 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                  option.value === day
                    ? "bg-primary font-semibold text-primary-foreground ring-primary"
                    : "bg-card text-foreground ring-border hover:bg-muted",
                )}
                key={option.value}
              >
                <input
                  checked={option.value === day}
                  className="sr-only"
                  name="day"
                  onChange={() => setDay(option.value)}
                  type="radio"
                  value={option.value}
                />
                {option.label}
              </label>
            ))}
          </div>
          <FieldError>{serverErrors.day}</FieldError>

          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium text-foreground">From</span>
              <select
                className={selectClass}
                name="from"
                onChange={(event) => setFrom(parseTimeParam(event.target.value))}
                value={toTimeParam(from)}
              >
                {fromOptions.map((minutes) => (
                  <option key={minutes} value={toTimeParam(minutes)}>
                    {formatClock(minutes)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium text-foreground">Until</span>
              <select
                className={selectClass}
                name="until"
                onChange={(event) => setUntil(parseTimeParam(event.target.value))}
                value={toTimeParam(until)}
              >
                {untilOptions.map((minutes) => (
                  <option key={minutes} value={toTimeParam(minutes)}>
                    {formatClock(minutes)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <FieldError>{serverErrors.from ?? serverErrors.until}</FieldError>

          {from < BREAKFAST_END ? (
            <p className="flex gap-2 text-xs text-muted-foreground">
              <Sunrise aria-hidden="true" className="size-4 shrink-0 text-gold-ink" />
              Before 11 AM a swipe only covers {formatCents(BREAKFAST_SWIPE_VALUE_IN_CENTS)}, so breakfast buyers get a
              smaller order budget.
            </p>
          ) : null}
        </Section>

        <Section step={2} title="How many swipes?">
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Swipes in this listing">
            {([1, 2] as const).map((count) => {
              const checked = count === swipeCount;
              return (
                <label
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg p-3 ring-1 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                    checked ? cn(swipeStyles[count].badge, "ring-2") : "bg-card text-foreground ring-border hover:bg-muted",
                  )}
                  key={count}
                >
                  <input
                    checked={checked}
                    className="sr-only"
                    name="swipes"
                    onChange={() => setSwipeCount(count)}
                    type="radio"
                    value={count}
                  />
                  <span aria-hidden="true" className="flex">
                    {Array.from({ length: count }, (_, index) => (
                      <Utensils className="size-4" key={index} />
                    ))}
                  </span>
                  <span>
                    <span className="block font-semibold">{count === 1 ? "1 swipe" : "2 swipes"}</span>
                    <span className="block text-xs opacity-80">{count === 1 ? "Single" : "Double, sold together"}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <FieldError>{serverErrors.swipes}</FieldError>
          <p className="text-xs text-muted-foreground">
            Temple allows up to two swipes in one order. A double is bought as one bundle, so the buyer gets both.
          </p>
        </Section>

        <Section step={3} title="Set your price">
          <div className="grid gap-1.5 text-sm">
            <label className="font-medium text-foreground" htmlFor={priceId}>
              Total price for the bundle
            </label>
            <div
              className={cn(
                "flex h-10 items-center rounded-lg border bg-card px-3 focus-within:ring-2 focus-within:ring-primary",
                priceError ? "border-rose-400/60" : "border-input",
              )}
            >
              <span aria-hidden="true" className="text-muted-foreground">
                $
              </span>
              <input
                aria-invalid={priceError ? true : undefined}
                autoComplete="off"
                className="h-full w-full bg-transparent pl-1 text-foreground tabular-nums outline-none placeholder:text-muted-foreground/70"
                id={priceId}
                inputMode="decimal"
                name="price"
                onChange={(event) => setPrice(event.target.value)}
                placeholder="8.00"
                value={price}
              />
            </div>
          </div>
          <FieldError>{priceError ?? serverErrors.price}</FieldError>
          <p className="text-xs text-muted-foreground">
            Up to {formatCents(maxPriceInCents(swipeCount))} for {swipeCount === 1 ? "one swipe" : "two swipes"}. Buyers
            see the cheapest listings first, so a lower price sells faster.
          </p>
        </Section>
      </div>

      <aside className="space-y-4 rounded-xl bg-card p-5 ring-1 ring-border lg:sticky lg:top-6">
        <h2 className="font-semibold">What buyers will see</h2>
        {priceInCents !== undefined && !priceError ? (
          <ul>
            <ListingCard listing={preview} now={now} showBuyButton={false} />
          </ul>
        ) : (
          <div className={cn("rounded-xl p-4 text-sm text-muted-foreground ring-1", style.card)}>
            <p className="flex items-center gap-1.5">
              <Clock aria-hidden="true" className="size-3.5 shrink-0" />
              {formatPickupWindow(preview, now)}
            </p>
            <p className="mt-2">Add a price to preview your listing.</p>
          </div>
        )}

        <FieldError>{serverErrors.restaurant}</FieldError>
        <FieldError>{state.status === "error" ? state.message : undefined}</FieldError>
        <Button
          className="h-12 w-full bg-primary text-base font-semibold text-foreground hover:bg-primary"
          disabled={!canSubmit}
          type="submit"
        >
          {pending ? "Posting…" : "Post listing"}
        </Button>
        <p className="text-xs text-muted-foreground">
          You&apos;re paid once the buyer confirms pickup. You can remove the listing any time before it sells.
        </p>
      </aside>
    </form>
  );
}

