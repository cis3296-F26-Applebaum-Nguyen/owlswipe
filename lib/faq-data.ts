export interface FaqItem {
    id: string;
    question: string;
    answer: string;
}

export interface FaqCategory {
    title: string;
    items: FaqItem[];
}

    export const FAQ_CATEGORIES: FaqCategory[] = [
    {
        title: "Account & Sign-In",
        items: [
        {
            id: "missing-confirmation-email",
            question: "Where is my confirmation email, or why is it hard to find?",
            answer:
            "Check your school email's Junk, Spam, or Clutter folder first university mail filters frequently flag automated one time sign in codes. Search your inbox for \"OwlSwipe\" or \"Supabase\", wait 1–2 minutes for delivery, and make sure you entered an approved school email address.",
        },
        {
            id: "school-email-required",
            question: "Why do I need a school email address to sign in?",
            answer:
            "OwlSwipe is for verified students only. Every account is tied to an approved school email address and verified with a one time code no passwords required.",
        },
        {
            id: "buy-and-sell-same-account",
            question: "Can I both buy and sell meal swipes with the same account?",
            answer:
            "Yes. One verified student account lets you post swipe listings as a seller and purchase swipes from other students as a buyer.",
        },
        ],
    },
    {
        title: "Buying & Picking Up a Swipe",
        items: [
        {
            id: "how-pickup-works",
            question: "How does the meal swipe handoff actually work?",
            answer:
            "After you purchase a swipe, the seller accepts the order, places the meal swipe through GrubHub, and saves the pickup name and order number (and can message you via order chat). You then show up to the restaurant at the pickup time and collect your food.",
        },
        {
            id: "card-vs-wallet",
            question: "What is the difference between paying by card vs. wallet balance?",
            answer:
            "Card purchases authorize the listing price in Stripe Checkout without debiting your wallet, and require pickup within 4 days. Wallet purchases reserve your available balance immediately. Either way, you're only charged when the seller accepts.",
        },
        {
            id: "confirm-pickup",
            question: "When am I charged?",
            answer:
            "When the seller accepts your order. Until then your payment is only on hold. Once they accept, the payment goes through and the seller is paid. There's nothing to confirm after pickup. If you don't show up for an accepted order, it isn't refunded.",
        },
        {
            id: "cancel-or-problem",
            question: "Can I cancel an order?",
            answer:
            "Yes, until the seller accepts it. Cancelling releases your card authorization or wallet reservation. After the seller accepts, you've been charged and the order can't be cancelled in the app. If something goes wrong, message the seller in the order chat.",
        },
        ],
    },
    {
        title: "Selling, Wallet & Refunds",
        items: [
        {
            id: "add-funds-limits",
            question: "How do I add funds to my OwlSwipe wallet?",
            answer:
            "You can deposit between $5 and $100 on the Balance page using Stripe Checkout. Funds appear in your available balance once the server verifies the completed payment.",
        },
        {
            id: "when-seller-gets-paid",
            question: "When do I get paid for a sale?",
            answer:
            "As soon as you accept the order. Before that, a new order's earnings show as Pending. Accepting charges the buyer and moves the money into your available balance.",
        },
        {
            id: "edit-or-cancel-listing",
            question: "Can I edit or remove a listing after posting it?",
            answer:
            "You can edit or remove unsold swipes at any time, without affecting orders that a buyer has already placed. Decline an order if you can't fulfill it. Once you accept, the buyer is charged, so only accept orders you can place.",
        },
        ],
    },
];