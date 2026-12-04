"use client";

import { Clock, Pencil, Plus, Trash2, Utensils } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";

import { deleteListing, updateListing } from "@/app/(dashboard)/listings/actions";
import { swipeStyles } from "@/components/marketplace/listing-card";
import { Button } from "@/components/ui/button";
import {
  endTimeOptions,
  listingDayAndTimes,
  listingDays,
  type ListingFieldErrors,
  maxPriceInCents,
  parsePriceToCents,
  priceProblem,
  startTimeOptions,
} from "@/lib/listings";
import {
  formatClock,
  type MarketplaceListing,
  PICKUP_DAY_END,
  parseTimeParam,
  toTimeParam,
} from "@/lib/marketplace";
import { marketplaceRestaurants } from "@/lib/restaurants";
import { cn, formatCents } from "@/lib/utils";

export type ActiveListingEntry = {
  listing: MarketplaceListing;
  restaurantName: string;
  /** Formatted on the server so Node and the browser space time ranges identically. */
  windowLabel: string;
};

type Props = {
  entries: ActiveListingEntry[];
  /** Server timestamp ISO string, for consistent day/time edit options. */
  now: string;
  unavailable?: boolean;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

function ActiveListingCard({ entry, now }: { entry: ActiveListingEntry; now: Date }) {
  const { listing, restaurantName, windowLabel } = entry;
  const router = useRouter();
  const initialWindow = listingDayAndTimes(listing);
  const days = listingDays(now).filter((option) => startTimeOptions(option.value, now).length > 0);

  const [mode, setMode] = useState<"view" | "edit" | "confirm-delete">("view");
  const [restaurant, setRestaurant] = useState(listing.restaurantSlug);
  const [chosenDay, setDay] = useState(initialWindow.day);
  const [chosenFrom, setFrom] = useState<number>(initialWindow.from);
  const [chosenUntil, setUntil] = useState<number>(initialWindow.until);
  const [swipeCount, setSwipeCount] = useState<1 | 2>(listing.swipeCount === 2 ? 2 : 1);
  const [price, setPrice] = useState((listing.totalPriceInCents / 100).toFixed(2));
  const [fieldErrors, setFieldErrors] = useState<ListingFieldErrors>({});
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const day = days.find((option) => option.value === chosenDay)?.value ?? days[0]?.value ?? initialWindow.day;
  const fromOptions = startTimeOptions(day, now);
  const from = fromOptions.includes(chosenFrom) ? chosenFrom : (fromOptions[0] ?? chosenFrom);
  const untilOptions = endTimeOptions(day, from, now);
  const until = untilOptions.includes(chosenUntil)
    ? chosenUntil
    : (untilOptions.at(-1) ?? PICKUP_DAY_END);

  const priceInCents = parsePriceToCents(price);
  const clientPriceError = price.trim() ? priceProblem(price, swipeCount) : undefined;
  const canSave = priceInCents !== undefined && !clientPriceError && !pending && fromOptions.length > 0 && untilOptions.length > 0;
  const swipes = `${listing.swipeCount} ${listing.swipeCount === 1 ? "swipe" : "swipes"}`;
  const style = swipeStyles[listing.swipeCount === 2 ? 2 : 1];

  function openEdit() {
    const current = listingDayAndTimes(listing);
    setRestaurant(listing.restaurantSlug);
    setDay(current.day);
    setFrom(current.from);
    setUntil(current.until);
    setSwipeCount(listing.swipeCount === 2 ? 2 : 1);
    setPrice((listing.totalPriceInCents / 100).toFixed(2));
    setFieldErrors({});
    setError(undefined);
    setMode("edit");
  }

  function submitEdit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    setFieldErrors({});
    startTransition(async () => {
      try {
        const result = await updateListing({
          listingId: listing.id,
          restaurant,
          swipes: String(swipeCount),
          day,
          from: toTimeParam(from),
          until: toTimeParam(until),
          price,
        });
        if (!result.ok) {
          if (result.errors) setFieldErrors(result.errors);
          if (result.message) setError(result.message);
          return;
        }
        setMode("view");
        router.refresh();
      } catch {
        setError("Connection interrupted. Refresh and try saving again.");
      }
    });
  }

  function confirmDelete() {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await deleteListing(listing.id);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setMode("view");
        router.refresh();
      } catch {
        setError("Connection interrupted. Refresh and try removing again.");
      }
    });
  }

  return (
    <li className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-border">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">
              {restaurantName} · {formatCents(listing.totalPriceInCents)}
            </p>
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1", style.badge)}>
              <Utensils aria-hidden="true" className="size-3" />
              {swipes}
            </span>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock aria-hidden="true" className="size-3.5" />
            {windowLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-400/30">
            Available
          </span>
          {mode === "view" ? (
            <>
              <Button disabled={pending} onClick={openEdit} size="sm" type="button" variant="outline">
                <Pencil aria-hidden="true" className="size-3.5" />
                Edit
              </Button>
              <Button
                disabled={pending}
                onClick={() => {
                  setError(undefined);
                  setMode("confirm-delete");
                }}
                size="sm"
                type="button"
                variant="ghost"
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                Delete
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {mode === "confirm-delete" ? (
        <div className="space-y-3 rounded-lg bg-muted p-3">
          <p className="text-sm font-medium">Remove this listing from the marketplace?</p>
          <p className="text-xs text-muted-foreground">
            Removing this listing takes it off the marketplace immediately so no one can buy it.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={pending}
              onClick={confirmDelete}
              size="sm"
              type="button"
            >
              {pending ? "Removing…" : "Confirm delete"}
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                setError(undefined);
                setMode("view");
              }}
              size="sm"
              type="button"
              variant="ghost"
            >
              Keep listing
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "edit" ? (
        <form className="space-y-3 rounded-lg bg-muted p-3.5" onSubmit={submitEdit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-medium text-foreground">
              Restaurant
              <select
                className={selectClass}
                onChange={(event) => setRestaurant(event.target.value)}
                value={restaurant}
              >
                {marketplaceRestaurants.map((option) => (
                  <option key={option.slug} value={option.slug}>
                    {option.name}
                  </option>
                ))}
              </select>
              {fieldErrors.restaurant ? (
                <span className="text-destructive">{fieldErrors.restaurant}</span>
              ) : null}
            </label>

            <label className="grid gap-1 text-xs font-medium text-foreground">
              Swipes
              <select
                className={selectClass}
                onChange={(event) => setSwipeCount(event.target.value === "2" ? 2 : 1)}
                value={String(swipeCount)}
              >
                <option value="1">1 swipe</option>
                <option value="2">2 swipes (bundle)</option>
              </select>
              {fieldErrors.swipes ? (
                <span className="text-destructive">{fieldErrors.swipes}</span>
              ) : null}
            </label>

            <label className="grid gap-1 text-xs font-medium text-foreground">
              Day
              <select
                className={selectClass}
                onChange={(event) => setDay(event.target.value)}
                value={day}
              >
                {days.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {fieldErrors.day ? <span className="text-destructive">{fieldErrors.day}</span> : null}
            </label>

            <label className="grid gap-1 text-xs font-medium text-foreground">
              Total price (USD)
              <input
                autoComplete="off"
                className={selectClass}
                inputMode="decimal"
                onChange={(event) => setPrice(event.target.value)}
                placeholder="8.00"
                value={price}
              />
              {clientPriceError ?? fieldErrors.price ? (
                <span className="text-destructive">{clientPriceError ?? fieldErrors.price}</span>
              ) : (
                <span className="font-normal text-muted-foreground">
                  Up to {formatCents(maxPriceInCents(swipeCount))}
                </span>
              )}
            </label>

            <label className="grid gap-1 text-xs font-medium text-foreground">
              From
              <select
                className={selectClass}
                onChange={(event) => {
                  const next = parseTimeParam(event.target.value);
                  if (next !== undefined) setFrom(next);
                }}
                value={toTimeParam(from)}
              >
                {fromOptions.map((minutes) => (
                  <option key={minutes} value={toTimeParam(minutes)}>
                    {formatClock(minutes)}
                  </option>
                ))}
              </select>
              {fieldErrors.from ? <span className="text-destructive">{fieldErrors.from}</span> : null}
            </label>

            <label className="grid gap-1 text-xs font-medium text-foreground">
              Until
              <select
                className={selectClass}
                onChange={(event) => {
                  const next = parseTimeParam(event.target.value);
                  if (next !== undefined) setUntil(next);
                }}
                value={toTimeParam(until)}
              >
                {untilOptions.map((minutes) => (
                  <option key={minutes} value={toTimeParam(minutes)}>
                    {formatClock(minutes)}
                  </option>
                ))}
              </select>
              {fieldErrors.until ? <span className="text-destructive">{fieldErrors.until}</span> : null}
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button disabled={!canSave} size="sm" type="submit">
              {pending ? "Saving…" : "Save changes"}
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                setError(undefined);
                setFieldErrors({});
                setMode("view");
              }}
              size="sm"
              type="button"
              variant="ghost"
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function ActiveListingsSection({ entries, now: renderedAt, unavailable }: Props) {
  const now = new Date(renderedAt);

  return (
    <section aria-labelledby="active-listings-heading" className="scroll-mt-24 space-y-4" id="active-listings">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold" id="active-listings-heading">
            Your active listings
          </h2>
          <p className="text-sm text-muted-foreground">
            Open swipes you&apos;ve posted. Edit details or delete a listing any time before a buyer checks out.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/listings/new">
            <Plus aria-hidden="true" className="size-4" />
            Sell a swipe
          </Link>
        </Button>
      </div>

      {unavailable ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-foreground" role="alert">
          Your active listings couldn&apos;t be loaded. Refresh to try again.
        </p>
      ) : entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input p-6 text-center text-sm text-muted-foreground">
          You don&apos;t have any active listings right now.
        </p>
      ) : (
        <ul className="grid gap-3">
          {entries.map((entry) => (
            <ActiveListingCard entry={entry} key={entry.listing.id} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}
