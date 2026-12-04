"use client";

import { MessageCircle, Receipt, SendHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";

import { sendChatMessage } from "@/app/(dashboard)/orders/actions";
import { Button } from "@/components/ui/button";
import { CAMPUS_TIME_ZONE } from "@/lib/marketplace";
import { CHAT_MESSAGE_MAX_LENGTH, type ChatMessage } from "@/lib/orders";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Everything needed to open one order's chat. */
export type OrderChatInfo = {
  orderId: string;
  /** Who the user is talking to: "buyer" or "seller". */
  otherParty: "buyer" | "seller";
  /** True while the order is accepted. Otherwise the chat is read-only. */
  canSend: boolean;
  restaurantName: string;
  /** Formatted on the server, since Node and the browser can space time ranges differently. */
  pickupLabel: string;
};

type MessageRow = {
  id: string;
  order_id: string;
  sender_id: string;
  body: string;
  kind: ChatMessage["kind"];
  created_at: string;
};

const fromRow = (row: MessageRow): ChatMessage => ({
  id: row.id,
  orderId: row.order_id,
  senderId: row.sender_id,
  body: row.body,
  kind: row.kind,
  createdAt: row.created_at,
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CAMPUS_TIME_ZONE,
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** Adds messages that aren't in the list yet (realtime and our own send can both deliver one). */
function merge(list: ChatMessage[], incoming: ChatMessage[]) {
  const ids = new Set(list.map((message) => message.id));
  const added = incoming.filter((message) => !ids.has(message.id));
  if (added.length === 0) return list;
  return [...list, ...added].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * The messages and message box for one order. Messages are read with the signed-in user's
 * session, so row level security only returns chats they're part of, and new ones arrive
 * live through Supabase Realtime while this is on screen.
 */
export function ChatThread({ chat, userId }: { chat: OrderChatInfo; userId: string }) {
  const { orderId, otherParty, canSend } = chat;
  const router = useRouter();
  const channelKey = useId();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string>();
  const [sending, startSending] = useTransition();
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    // Subscribe first, then load, so nothing sent in between is missed (merge drops repeats).
    const channel = supabase
      .channel(`order-chat-${orderId}-${channelKey}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "order_messages", filter: `order_id=eq.${orderId}` },
        (payload) => {
          const message = fromRow(payload.new as MessageRow);
          setMessages((list) => merge(list, [message]));
          // The seller sent the order number: reload the page so the pinned details show.
          if (message.kind === "order_details" && message.senderId !== userId) router.refresh();
        },
      )
      .subscribe();

    supabase
      .from("order_messages")
      .select("id, order_id, sender_id, body, kind, created_at")
      .eq("order_id", orderId)
      .order("created_at")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setLoadError("Messages couldn't be loaded. Close the chat and try again.");
        else setMessages((list) => merge(list, (data as MessageRow[]).map(fromRow)));
        setLoaded(true);
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [orderId, userId, router, channelKey]);

  // Keep the newest message in view.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  function send(event?: FormEvent) {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSendError(undefined);
    startSending(async () => {
      const result = await sendChatMessage(orderId, body);
      if (!result.message) {
        setSendError(result.error);
        return;
      }
      setDraft("");
      setMessages((list) => merge(list, [result.message]));
    });
  }

  // Enter sends; Shift+Enter starts a new line.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) send(event);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <ol
        aria-label={`Messages with the ${otherParty}`}
        aria-live="polite"
        className="min-h-40 flex-1 space-y-2 overflow-y-auto pr-1"
        ref={listRef}
      >
        {!loaded ? (
          <li className="py-6 text-center text-sm text-muted-foreground">Loading messages…</li>
        ) : loadError ? (
          <li className="py-6 text-center text-sm text-destructive">{loadError}</li>
        ) : messages.length === 0 ? (
          <li className="py-6 text-center text-sm text-muted-foreground">
            No messages yet.{canSend ? ` Say hi to the ${otherParty}.` : ""}
          </li>
        ) : (
          messages.map((message) => {
            const mine = message.senderId === userId;
            const time = timeFormatter.format(new Date(message.createdAt));
            if (message.kind === "order_details") {
              return (
                <li
                  className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-400/30"
                  key={message.id}
                >
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Receipt aria-hidden="true" className="size-4" />
                    Order details
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{message.body}</p>
                  <p className="mt-1 text-xs opacity-70">{time}</p>
                </li>
              );
            }
            return (
              <li className={cn("flex", mine ? "justify-end" : "justify-start")} key={message.id}>
                <div
                  className={cn(
                    "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                    mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-muted text-foreground",
                  )}
                >
                  <p className="whitespace-pre-wrap break-words">{message.body}</p>
                  <p className={cn("mt-0.5 text-[0.7rem]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                    {mine ? "You" : `The ${otherParty}`} · {time}
                  </p>
                </div>
              </li>
            );
          })
        )}
      </ol>

      {canSend ? (
        <form className="space-y-1.5" onSubmit={send}>
          <div className="flex items-end gap-2">
            <label className="sr-only" htmlFor={`chat-${orderId}-${channelKey}`}>
              Message the {otherParty}
            </label>
            <textarea
              className="max-h-32 min-h-10 flex-1 resize-y rounded-md bg-card px-3 py-2 text-sm ring-1 ring-input placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring"
              id={`chat-${orderId}-${channelKey}`}
              maxLength={CHAT_MESSAGE_MAX_LENGTH}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={`Message the ${otherParty}`}
              rows={1}
              value={draft}
            />
            <Button aria-label="Send message" disabled={!draft.trim() || sending} size="icon" type="submit">
              <SendHorizontal aria-hidden="true" />
            </Button>
          </div>
          {sendError ? (
            <p className="text-xs text-destructive" role="alert">
              {sendError}
            </p>
          ) : null}
        </form>
      ) : (
        <p className="text-center text-xs text-muted-foreground">This order is finished, so the chat is closed.</p>
      )}
    </div>
  );
}

/**
 * A chat window for one order. The thread (and its realtime subscription) only exists while
 * the window is open.
 */
export function ChatDialog({ chat, userId, onClose }: { chat: OrderChatInfo | null; userId: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (chat && !dialog.open) dialog.showModal();
    if (!chat && dialog.open) dialog.close();
  }, [chat]);

  return (
    <dialog
      aria-labelledby={titleId}
      className="m-auto h-[min(40rem,calc(100dvh-2rem))] w-[min(32rem,calc(100%-2rem))] rounded-xl bg-background p-0 text-foreground shadow-2xl ring-1 ring-border backdrop:bg-black/60"
      // Esc closes the dialog natively; keep React's state in sync. Closing it from the effect
      // above also fires this, but by then there's no chat, so onClose isn't called twice.
      onClose={() => chat && onClose()}
      // Clicking the backdrop (the dialog element itself) closes it.
      onClick={(event) => event.target === event.currentTarget && onClose()}
      ref={dialogRef}
    >
      {chat ? (
        <div className="flex h-full flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
            <div className="min-w-0">
              <h2 className="truncate font-semibold" id={titleId}>
                Chat with the {chat.otherParty}
              </h2>
              <p className="truncate text-sm text-muted-foreground">
                {chat.restaurantName} · {chat.pickupLabel}
              </p>
            </div>
            <button
              aria-label="Close chat"
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={onClose}
              type="button"
            >
              <X className="size-5" />
            </button>
          </div>
          <ChatThread chat={chat} key={chat.orderId} userId={userId} />
        </div>
      ) : null}
    </dialog>
  );
}

/** The "Message buyer/seller" button on an order card. It opens that order's chat window. */
export function MessageButton({ chat, userId }: { chat: OrderChatInfo; userId: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)} size="sm" variant="outline">
        <MessageCircle aria-hidden="true" />
        {chat.canSend ? `Message ${chat.otherParty}` : "View messages"}
      </Button>
      <ChatDialog chat={open ? chat : null} onClose={() => setOpen(false)} userId={userId} />
    </>
  );
}
