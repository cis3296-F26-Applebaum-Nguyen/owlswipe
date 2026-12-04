// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

let db: PGlite;
const seller = "00000000-0000-4000-8000-000000000001";
const buyer = "00000000-0000-4000-8000-000000000002";
const other = "00000000-0000-4000-8000-000000000003";

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create role supabase_auth_admin;
    create publication supabase_realtime;
    create schema auth; create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  for (const file of readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
  // Existing database invariants must still hold after the new migration.
  await db.exec(readFileSync("supabase/tests/database.sql", "utf8"));
}, 60000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("begin");
  await db.query("insert into auth.users(id,email) values($1,'seller@temple.edu'),($2,'buyer@temple.edu'),($3,'other@temple.edu')", [seller,buyer,other]);
});
afterEach(async () => { await db.exec("rollback"); });

async function listing() {
  const result = await db.query<{ id: string; pickup: string }>(`insert into public.listings(seller_id,restaurant_slug,swipe_count,total_price_in_cents,available_from,available_until)
    values($1,'wingstop',1,700,date_trunc('hour',now())+interval '2 hours',date_trunc('hour',now())+interval '4 hours')
    returning id,available_from::text as pickup`, [seller]);
  return result.rows[0];
}
async function fund() {
  await db.query("insert into public.payments(user_id,type,status,amount_in_cents) values($1,'deposit','succeeded',1000)", [buyer]);
}
async function reserve(method = "card", user = buyer, offer?: Awaited<ReturnType<typeof listing>>, id = randomUUID()) {
  const item = offer ?? await listing();
  const result = await db.query<{ id: string; order_id: string; status: string }>(
    "select * from public.payment_reserve($1,$2,$3,$4,$5,'Wings',null)", [id,user,method,item.id,item.pickup]);
  return result.rows[0];
}
async function sync(id: string, state: string, intent: string | null = "pi_test") {
  await db.query("select public.payment_sync($1,$2,$3,700,'usd')", [id,intent,state]);
}
async function action(order: string, user: string, name: string, note = "", reason: string | null = null) {
  return db.query<{ status: string }>("select * from public.payment_order_action($1,$2,$3,$4,$5)", [user,order,name,note,reason]);
}
async function allowPickup(order: string) {
  // Test fixture only: simulate time advancing without waiting two hours.
  await db.exec("set local session_replication_role = replica");
  await db.query("update public.orders set pickup_at = now() - interval '1 minute' where id = $1", [order]);
  await db.exec("set local session_replication_role = origin");
}

describe("payment database transactions", () => {
  it("cancels a late card authorization instead of confirming a missed pickup slot", async () => {
    const op = await reserve();
    await allowPickup(op.order_id);
    await sync(op.id,"authorized");
    expect((await db.query<{ status: string }>("select status from public.payment_sessions where id=$1",[op.id])).rows[0].status).toBe("cancelling");
    expect((await db.query<{ count: number }>("select count(*)::int from public.payments where type='sale'")).rows[0].count).toBe(0);
    await sync(op.id,"cancelled");
    expect((await db.query<{ status: string }>("select status from public.orders where id=$1",[op.order_id])).rows[0].status).toBe("cancelled");
  });

  it("lets the payer and seller read an operation but hides it from other users", async () => {
    await reserve();
    await db.exec("set local role authenticated");
    for (const [user, expected] of [[buyer,1],[seller,1],[other,0]] as const) {
      await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);
      expect((await db.query<{ count: number }>("select count(*)::int from public.payment_sessions")).rows[0].count).toBe(expected);
    }
    await db.exec("reset role");
  });

  it("reconciles partial and repeated deposit refunds without duplicate debits", async () => {
    const id = randomUUID();
    await db.query("select public.payment_reserve($1,$2,'card',null,null,null,700)", [id,buyer]);
    await sync(id,"succeeded");
    for (const amount of [200,200,100,700]) await db.query("select public.payment_refund($1,'pi_test',$2)",[id,amount]);
    const entries = await db.query<{ type: string; amount_in_cents: number }>("select type,amount_in_cents from public.payments order by type");
    expect(entries.rows).toEqual([{ type:"deposit",amount_in_cents:700 },{ type:"reversal",amount_in_cents:700 }]);
  });

  it("reverses seller earnings for a card refund without crediting the buyer's wallet", async () => {
    const op = await reserve(); await sync(op.id,"authorized");
    await action(op.order_id,seller,"accept"); await action(op.order_id,seller,"pickup","Sam #123"); await allowPickup(op.order_id);
    await action(op.order_id,buyer,"complete"); await sync(op.id,"succeeded");
    await db.query("select public.payment_refund($1,'pi_test',700)",[op.id]);
    await db.query("select public.payment_refund($1,'pi_test',700)",[op.id]);
    expect((await db.query<{ user_id: string; type: string; funding_source: string }>("select user_id,type,funding_source from public.payments where type in ('refund','reversal') order by type")).rows)
      .toEqual([{ user_id:buyer,type:"refund",funding_source:"card" },{ user_id:seller,type:"reversal",funding_source:"wallet" }]);
  });

  it("uses the listing's price and reserves inventory atomically", async () => {
    const item = await listing();
    const op = await reserve("card",buyer,item);
    expect(op.status).toBe("pending");
    expect((await db.query<{ status: string }>("select status from public.listings where id=$1", [item.id])).rows[0].status).toBe("sold_out");
    expect((await db.query<{ amount_in_cents: number }>("select amount_in_cents from public.payment_sessions where id=$1", [op.id])).rows[0].amount_in_cents).toBe(700);
    await expect(reserve("card",other,item)).rejects.toThrow(/no longer available/);
  });

  it("rejects self-purchases", async () => { await expect(reserve("card",seller)).rejects.toThrow(/own listing/); });

  it("reuses a request ID without reserving or debiting twice", async () => {
    await fund(); const item = await listing(); const id = randomUUID();
    const first = await reserve("wallet",buyer,item,id);
    expect(await reserve("wallet",buyer,item,id)).toEqual(first);
    expect((await db.query<{ count: number }>("select count(*)::int as count from public.payments where type='purchase'")).rows[0].count).toBe(1);
  });

  it("prevents spending funds already reserved by another wallet order", async () => {
    await fund(); await reserve("wallet");
    await expect(reserve("wallet")).rejects.toThrow(/Not enough wallet funds/);
  });

  it("doesn't let pending deposits fund a purchase", async () => {
    await db.query("select public.payment_reserve($1,$2,'card',null,null,null,1000)", [randomUUID(),buyer]);
    await expect(reserve("wallet")).rejects.toThrow(/Not enough wallet funds/);
  });

  it("credits a confirmed deposit exactly once", async () => {
    const id = randomUUID();
    await db.query("select public.payment_reserve($1,$2,'card',null,null,null,700)", [id,buyer]);
    await sync(id,"succeeded"); await sync(id,"succeeded");
    expect((await db.query<{ sum: number }>("select sum(amount_in_cents)::int from public.payments where status='succeeded'")).rows[0].sum).toBe(700);
  });

  it("makes authorization retry-safe and keeps card purchases out of the wallet", async () => {
    const op = await reserve(); await sync(op.id,"authorized"); await sync(op.id,"authorized");
    const rows = await db.query<{ type: string; funding_source: string; status: string }>("select type,funding_source,status from public.payments order by type");
    expect(rows.rows).toEqual([{ type:"purchase",funding_source:"card",status:"pending" },{ type:"sale",funding_source:"wallet",status:"pending" }]);
  });

  it("requires buyer confirmation after acceptance and pickup details", async () => {
    const op = await reserve(); await sync(op.id,"authorized");
    await action(op.order_id,seller,"accept");
    await action(op.order_id,seller,"pickup","Sam, GrubHub #123");
    await allowPickup(op.order_id);
    expect((await action(op.order_id,buyer,"complete")).rows[0].status).toBe("capturing");
    await sync(op.id,"succeeded"); await sync(op.id,"succeeded");
    expect((await db.query<{ status: string }>("select status from public.orders where id=$1", [op.order_id])).rows[0].status).toBe("completed");
    expect((await db.query<{ count: number }>("select count(*)::int from public.payments where type='sale' and status='succeeded'")).rows[0].count).toBe(1);
  });

  it("completes wallet purchases atomically", async () => {
    await fund(); const op = await reserve("wallet");
    await action(op.order_id,seller,"accept"); await action(op.order_id,seller,"pickup","Sam #123"); await allowPickup(op.order_id);
    expect((await action(op.order_id,buyer,"complete")).rows[0].status).toBe("succeeded");
    await action(op.order_id,buyer,"complete");
    expect((await db.query<{ count: number }>("select count(*)::int from public.payments where type='sale'")).rows[0].count).toBe(1);
  });

  it("releases declined wallet reservations and makes the listing available", async () => {
    await fund(); const item = await listing(); const op = await reserve("wallet",buyer,item);
    await action(op.order_id,seller,"decline","No wings","item_unavailable");
    expect((await db.query<{ status: string }>("select status from public.orders where id=$1",[op.order_id])).rows[0].status).toBe("declined");
    expect((await db.query<{ status: string }>("select status from public.listings where id=$1",[item.id])).rows[0].status).toBe("available");
    expect((await db.query<{ count: number }>("select count(*)::int from public.payments where type in ('purchase','sale') and status='failed'")).rows[0].count).toBe(2);
  });

  it("doesn't revive a cancelled payment when an older authorization arrives", async () => {
    const op = await reserve(); await sync(op.id,"cancelled"); await sync(op.id,"authorized");
    expect((await db.query<{ status: string }>("select status from public.payment_sessions where id=$1",[op.id])).rows[0].status).toBe("cancelled");
  });

  it("doesn't allow browser roles to execute privileged payment functions", async () => {
    const result = await db.query<{ permitted: boolean }>("select has_function_privilege('authenticated','public.payment_reserve(uuid,uuid,text,uuid,timestamptz,text,integer)','execute') as permitted");
    expect(result.rows[0].permitted).toBe(false);
  });

  it("rejects a mismatched Stripe amount", async () => {
    const op = await reserve();
    await expect(db.query("select public.payment_sync($1,'pi_bad','authorized',1,'usd')", [op.id])).rejects.toThrow(/mismatch/);
  });

  it("rejects another user's order action", async () => {
    const op = await reserve(); await sync(op.id,"authorized");
    await expect(action(op.order_id,other,"accept")).rejects.toThrow(/not found/);
  });

  it("doesn't allow the seller to confirm their own pickup", async () => {
    const op = await reserve(); await sync(op.id,"authorized");
    await action(op.order_id,seller,"accept");
    await expect(action(op.order_id,seller,"complete")).rejects.toThrow(/Only the buyer/);
  });

  it("doesn't allow early pickup confirmation", async () => {
    const op = await reserve(); await sync(op.id,"authorized");
    await action(op.order_id,seller,"accept"); await action(op.order_id,seller,"pickup","Sam #123");
    await expect(action(op.order_id,buyer,"complete")).rejects.toThrow(/pickup time/);
  });

  it("pauses completion of a reported order", async () => {
    const op = await reserve(); await sync(op.id,"authorized");
    await action(op.order_id,seller,"accept"); await action(op.order_id,seller,"pickup","Sam #123");
    await allowPickup(op.order_id); await action(op.order_id,buyer,"report");
    await expect(action(op.order_id,buyer,"complete")).rejects.toThrow(/Confirm pickup/);
  });

  it("credits a deposit that succeeded while cancellation was requested", async () => {
    const id = randomUUID();
    await db.query("select public.payment_reserve($1,$2,'card',null,null,null,700)", [id,buyer]);
    await db.query("select public.payment_cancel_request($1,$2)",[id,buyer]);
    await sync(id,"succeeded");
    expect((await db.query<{ status: string }>("select status from public.payment_sessions where id=$1",[id])).rows[0].status).toBe("succeeded");
  });

  it("keeps cancelled and captured decisions mutually exclusive", async () => {
    const op = await reserve(); await sync(op.id,"authorized");
    await action(op.order_id,seller,"accept"); await action(op.order_id,seller,"pickup","Sam #123"); await allowPickup(op.order_id);
    await action(op.order_id,buyer,"complete");
    await expect(action(op.order_id,seller,"cancel")).rejects.toThrow(/cannot be cancelled/);
  });

  it("allows buyer pickup confirmation using structured order-chat pickup details", async () => {
    const op = await reserve(); await sync(op.id,"authorized");
    await action(op.order_id,seller,"accept");
    await db.query("update public.orders set grubhub_order_number = '4821', pickup_name = 'Sam' where id = $1", [op.order_id]);
    await allowPickup(op.order_id);
    expect((await action(op.order_id,buyer,"complete")).rows[0].status).toBe("capturing");
  });

  it("blocks the seller from cancelling while the buyer's checkout is still payment_pending", async () => {
    const op = await reserve();
    await db.exec("savepoint seller_cancel");
    await expect(action(op.order_id,seller,"cancel")).rejects.toThrow(/Wait for the buyer/);
    await db.exec("rollback to savepoint seller_cancel");
    expect((await action(op.order_id,buyer,"cancel")).rows[0].status).toBe("cancelling");
  });
});
