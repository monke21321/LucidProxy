import { Plus } from "lucide-react";

const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: "How does ReviewBoost work?",
    a: "You add your business and your Google review link. ReviewBoost gives you a unique QR code and a short review link. When a customer scans the code or taps the link, they land directly on your Google review form, and the visit is counted in your dashboard.",
  },
  {
    q: "Where do I find my Google review link?",
    a: (
      <>
        Open your Google Business Profile (search your business name on Google while signed in, or go to
        business.google.com), choose <strong>Ask for reviews</strong> or <strong>Share review form</strong>, and copy the
        link. It usually looks like <code className="rounded bg-navy-100 px-1 py-0.5 text-[13px]">g.page/r/…/review</code>.
        You can also paste your Google Place ID and we&apos;ll build the link for you.
      </>
    ),
  },
  {
    q: "Does ReviewBoost write or post reviews?",
    a: "No, never. Customers write their own reviews in their own words on Google. ReviewBoost doesn't create, edit, post or filter reviews. It just makes it easy for customers to find your review page.",
  },
  {
    q: "Is this allowed under Google's review policies?",
    a: "Yes. Google encourages businesses to ask customers for reviews. What it prohibits is fake reviews, paying or rewarding customers for reviews, and \"review gating\" (only asking happy customers). ReviewBoost sends every customer to the same Google review page with no filtering, so you can ask everyone the same way.",
  },
  {
    q: "What counts as a scan or a click?",
    a: "A scan is counted when someone opens your QR code, and a click when someone opens your review link. We ignore link-preview bots (like the ones that fetch links pasted into chats) and repeat visits from the same device within 30 minutes. Google doesn't share who leaves a review, so we report visits to your review page, never invented review counts.",
  },
  {
    q: "Can I change my review link after printing my QR code?",
    a: "Yes. Your QR code points to ReviewBoost, which forwards to your Google page. Update your link in the dashboard at any time and every printed code keeps working.",
  },
  {
    q: "What happens if I cancel?",
    a: "You keep access until the end of your billing period. After that your codes are paused (customers see a short notice instead of your review page). Resubscribe any time and the same printed codes work again.",
  },
  {
    q: "Can I switch plans later?",
    a: "Yes. Upgrade or downgrade from the Billing page at any time. Changes are prorated automatically.",
  },
];

export function Faq() {
  return (
    <div className="divide-y divide-navy-100 rounded-2xl border border-navy-100 bg-white">
      {FAQS.map((item) => (
        <details key={item.q} className="group px-5 sm:px-6">
          <summary className="flex cursor-pointer items-center justify-between gap-6 py-5 text-left text-[15px] font-medium text-navy-950 transition-colors hover:text-navy-700">
            {item.q}
            <Plus
              className="size-4 shrink-0 text-navy-400 transition-transform duration-300 group-open:rotate-45"
              aria-hidden="true"
            />
          </summary>
          <div className="-mt-1 pb-5 pr-8 text-[15px] leading-relaxed text-navy-600 group-open:animate-fade-in">
            {item.a}
          </div>
        </details>
      ))}
    </div>
  );
}
