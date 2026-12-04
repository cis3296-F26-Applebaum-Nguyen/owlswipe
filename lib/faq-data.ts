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
            "Card purchases authorize the listing price in Stripe Checkout without debiting your wallet, and require pickup within 4 days so the authorization can be captured. Wallet purchases reserve your available balance immediately.",
        },
        {
            id: "confirm-pickup",
            question: "When should I confirm that I received my order?",
            answer:
            "Confirm in your Orders page after the scheduled pickup time once you have collected your order. Confirming captures the payment (or finalizes the wallet reservation) and releases the earnings to the seller.",
        },
        {
            id: "cancel-or-problem",
            question: "Can I cancel an order or report an issue with my pickup?",
            answer:
            "You can cancel an order before the seller accepts it to release your card authorization or wallet reservation. After seller acceptance, if the pickup details are wrong or the swipe fails, report a problem on the order this pauses completion and holds payout until resolved.",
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
            question: "Why are my sales earnings showing as Pending?",
            answer:
            "Earnings remain pending while an order is active. Once the buyer confirms pickup after the pickup window, your payout moves into your available balance.",
        },
        {
            id: "edit-or-cancel-listing",
            question: "Can I edit or remove a listing after posting it?",
            answer:
            "You can edit or remove unsold swipes at any time, without affecting orders that a buyer has already placed. You can also cancel an active order if you are unable to fulfill it.",
        },
        ],
    },
];