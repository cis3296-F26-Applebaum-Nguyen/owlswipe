import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type ChatMenuItem, ChatsMenu } from "@/components/chats-menu";
import { ChatThread, MessageButton, type OrderChatInfo } from "@/components/orders/order-chat";

const me = "user-me";
const seller = "user-seller";

const row = (id: string, sender: string, body: string, minute: number, kind = "text") => ({
  id,
  order_id: "order-1",
  sender_id: sender,
  body,
  kind,
  created_at: `2026-12-04T17:${String(minute).padStart(2, "0")}:00Z`,
});

// A fake Supabase browser client: one stored realtime handler and a fixed message list.
const supabase = vi.hoisted(() => ({
  rows: [] as unknown[],
  onInsert: undefined as undefined | ((payload: { new: unknown }) => void),
  removed: 0,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => {
    const channel = {
      on: (_event: string, _filter: unknown, handler: (payload: { new: unknown }) => void) => {
        supabase.onInsert = handler;
        return channel;
      },
      subscribe: () => channel,
    };
    const query = {
      select: () => query,
      eq: () => query,
      order: () => Promise.resolve({ data: supabase.rows, error: null }),
    };
    return {
      channel: () => channel,
      removeChannel: () => {
        supabase.removed += 1;
      },
      from: () => query,
    };
  },
}));

// Like Next's, the router object stays the same between renders.
const { router, refresh } = vi.hoisted(() => {
  const refresh = vi.fn();
  return { router: { refresh }, refresh };
});
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const sendChatMessage = vi.fn();
vi.mock("@/app/(dashboard)/orders/actions", () => ({
  sendChatMessage: (...args: unknown[]) => sendChatMessage(...args),
}));

// jsdom doesn't implement modal dialogs; these stand in for the browser's.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
  this.dispatchEvent(new Event("close"));
};

const chat = (otherParty: "buyer" | "seller", canSend = true): OrderChatInfo => ({
  orderId: "order-1",
  otherParty,
  canSend,
  restaurantName: "Chick-fil-A",
  pickupLabel: "Tomorrow, 12:30 – 12:45 PM",
});

beforeEach(() => {
  supabase.rows = [row("m1", seller, "Ordering at 12:15", 1), row("m2", me, "Thanks!", 2)];
  supabase.onInsert = undefined;
  supabase.removed = 0;
  refresh.mockClear();
  sendChatMessage.mockReset();
});

describe("ChatThread", () => {
  it("loads the order's messages and labels who sent them", async () => {
    render(<ChatThread chat={chat("seller")} userId={me} />);
    expect(await screen.findByText("Ordering at 12:15")).toBeInTheDocument();
    expect(screen.getByText("Thanks!")).toBeInTheDocument();
    expect(screen.getByText(/^The seller ·/)).toBeInTheDocument();
    expect(screen.getByText(/^You ·/)).toBeInTheDocument();
  });

  it("shows live messages once, and reloads the page when order details arrive", async () => {
    render(<ChatThread chat={chat("seller")} userId={me} />);
    await screen.findByText("Thanks!");

    act(() => supabase.onInsert?.({ new: row("m3", seller, "Here in 5", 3) }));
    act(() => supabase.onInsert?.({ new: row("m3", seller, "Here in 5", 3) }));
    expect(screen.getAllByText("Here in 5")).toHaveLength(1);
    expect(refresh).not.toHaveBeenCalled();

    act(() => supabase.onInsert?.({ new: row("m4", seller, "GrubHub order #4821, under the name Max.", 4, "order_details") }));
    expect(screen.getByText("Order details")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("sends a message and shows it without waiting for realtime", async () => {
    sendChatMessage.mockResolvedValue({
      message: { id: "m5", orderId: "order-1", senderId: me, body: "On my way", kind: "text", createdAt: "2026-12-04T17:05:00Z" },
    });
    render(<ChatThread chat={chat("seller")} userId={me} />);
    await screen.findByText("Thanks!");

    const box = screen.getByLabelText("Message the seller");
    fireEvent.change(box, { target: { value: "  On my way  " } });
    fireEvent.keyDown(box, { key: "Enter" });

    await waitFor(() => expect(screen.getByText("On my way")).toBeInTheDocument());
    expect(sendChatMessage).toHaveBeenCalledWith("order-1", "On my way");
    expect(box).toHaveValue("");
  });

  it("shows the server's error and keeps the draft when sending fails", async () => {
    sendChatMessage.mockResolvedValue({ error: "The chat for this order is closed. Refresh the page." });
    render(<ChatThread chat={chat("buyer")} userId={me} />);
    await screen.findByText("Thanks!");

    fireEvent.change(screen.getByLabelText("Message the buyer"), { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The chat for this order is closed");
    expect(screen.getByLabelText("Message the buyer")).toHaveValue("Hello");
  });

  it("is read-only for finished orders and unsubscribes when it goes away", async () => {
    const { unmount } = render(<ChatThread chat={chat("seller", false)} userId={me} />);
    expect(await screen.findByText("Thanks!")).toBeInTheDocument();
    expect(screen.queryByLabelText("Message the seller")).not.toBeInTheDocument();
    expect(screen.getByText(/the chat is closed/)).toBeInTheDocument();
    unmount();
    expect(supabase.removed).toBe(1);
  });
});

describe("MessageButton", () => {
  it("opens the order's chat window only when clicked", async () => {
    render(<MessageButton chat={chat("buyer")} userId={me} />);
    expect(screen.queryByText("Thanks!")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Message buyer" }));
    expect(await screen.findByText("Thanks!")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Chat with the buyer" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close chat" }));
    expect(screen.queryByText("Thanks!")).not.toBeInTheDocument();
    expect(supabase.removed).toBe(1);
  });

  it("says View messages on finished orders", () => {
    render(<MessageButton chat={chat("seller", false)} userId={me} />);
    expect(screen.getByRole("button", { name: "View messages" })).toBeInTheDocument();
  });
});

describe("ChatsMenu", () => {
  const items: ChatMenuItem[] = [
    { ...chat("seller"), orderId: "order-1", role: "bought", lastMessage: { body: "Ordering at 12:15", fromMe: false } },
    { ...chat("buyer"), orderId: "order-2", role: "sold", restaurantName: "Wingstop", lastMessage: { body: "On my way", fromMe: true } },
    { ...chat("buyer", false), orderId: "order-3", role: "sold", restaurantName: "Panera Bread" },
  ];

  it("counts open chats where the other person spoke last", () => {
    render(<ChatsMenu chats={items} userId={me} />);
    expect(screen.getByRole("button", { name: "Chats, 1 waiting for your reply" })).toHaveTextContent("1");
  });

  it("lists chats and opens the chosen one", async () => {
    render(<ChatsMenu chats={items} userId={me} />);
    fireEvent.click(screen.getByRole("button", { name: /^Chats/ }));
    expect(screen.getByText("You: On my way")).toBeInTheDocument();
    expect(screen.getByText("No messages yet")).toBeInTheDocument();
    expect(screen.getByText("Sold · Closed")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Chick-fil-A/ }));
    expect(await screen.findByText("Thanks!")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Chat with the seller" })).toBeInTheDocument();
  });

  it("explains when there are no chats yet", () => {
    render(<ChatsMenu chats={[]} userId={me} />);
    fireEvent.click(screen.getByRole("button", { name: "Chats" }));
    expect(screen.getByText(/No chats yet/)).toBeInTheDocument();
  });
});
