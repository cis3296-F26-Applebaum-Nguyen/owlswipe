"use client";

import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ChatDialog, type OrderChatInfo } from "@/components/orders/order-chat";
import { cn } from "@/lib/utils";

export type ChatMenuItem = OrderChatInfo & {
  role: "sold" | "bought";
  lastMessage?: { body: string; fromMe: boolean };
};

/**
 * The chat icon in the header. It lists the user's order chats (open ones first) and opens
 * the chosen one in a chat window. A dot marks chats where the other person spoke last.
 */
export function ChatsMenu({ chats, userId }: { chats: ChatMenuItem[] | null; userId: string }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState<OrderChatInfo | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Open chats where the latest message is from the other person.
  const waiting = (chats ?? []).filter((chat) => chat.canSend && chat.lastMessage && !chat.lastMessage.fromMe).length;

  // Close the list on Escape or a click outside it.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        aria-expanded={menuOpen}
        aria-haspopup="true"
        aria-label={waiting > 0 ? `Chats, ${waiting} waiting for your reply` : "Chats"}
        className="relative grid size-9 place-items-center rounded-md ring-1 ring-border transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setMenuOpen((open) => !open)}
        type="button"
      >
        <MessageCircle aria-hidden="true" className="size-[1.15rem]" />
        {waiting > 0 ? (
          <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[0.7rem] font-bold text-primary-foreground ring-2 ring-background">
            {waiting}
          </span>
        ) : null}
      </button>

      {menuOpen ? (
        <div className="absolute right-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl bg-background shadow-xl ring-1 ring-border">
          <p className="border-b border-border px-4 py-3 text-sm font-semibold">Chats</p>
          {chats === null ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Chats couldn&apos;t be loaded. Refresh the page to try again.
            </p>
          ) : chats.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              No chats yet. A chat opens when the seller accepts an order.
            </p>
          ) : (
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {chats.map((chat) => {
                const needsReply = chat.canSend && chat.lastMessage && !chat.lastMessage.fromMe;
                return (
                  <li key={chat.orderId}>
                    <button
                      className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                      onClick={() => {
                        setMenuOpen(false);
                        setActive(chat);
                      }}
                      type="button"
                    >
                      <span
                        aria-hidden="true"
                        className={cn("mt-1.5 size-2 shrink-0 rounded-full", needsReply ? "bg-primary" : "bg-transparent")}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">{chat.restaurantName}</span>
                          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.7rem] font-medium text-muted-foreground">
                            {chat.role === "sold" ? "Sold" : "Bought"}
                            {chat.canSend ? "" : " · Closed"}
                          </span>
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{chat.pickupLabel}</span>
                        <span className={cn("mt-0.5 block truncate text-sm", needsReply ? "font-medium" : "text-muted-foreground")}>
                          {chat.lastMessage
                            ? `${chat.lastMessage.fromMe ? "You: " : ""}${chat.lastMessage.body}`
                            : "No messages yet"}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      <ChatDialog
        chat={active}
        onClose={() => {
          setActive(null);
          // Update the latest messages shown in the list.
          router.refresh();
        }}
        userId={userId}
      />
    </div>
  );
}
