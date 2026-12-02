import type { Metadata } from "next";
import { SimplePage } from "@/components/marketing/simple-page";
import { SUPPORT_EMAIL } from "@/lib/env";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <SimplePage title="Terms of service" subtitle="The rules for using ReviewBoost.">
      <p>
        By creating an account or using ReviewBoost you agree to these terms. If you are using ReviewBoost for a
        business, you confirm you are authorized to act for that business.
      </p>

      <h2>The service</h2>
      <p>
        ReviewBoost provides QR codes, review links, print materials and analytics that direct your customers to your
        Google review page. ReviewBoost never writes, posts, edits or removes reviews, and we cannot guarantee any number
        of reviews or any rating.
      </p>

      <h2>Acceptable use</h2>
      <p>You agree to follow Google&apos;s review policies. In particular, you will not use ReviewBoost to:</p>
      <ul>
        <li>post, buy or solicit fake reviews, or write reviews on your own business;</li>
        <li>offer discounts, gifts or other incentives in exchange for reviews;</li>
        <li>selectively ask only customers you expect to leave positive reviews (&quot;review gating&quot;);</li>
        <li>point codes at a business you do not own or manage, or impersonate another business.</li>
      </ul>
      <p>We may suspend accounts that break these rules.</p>

      <h2>Subscriptions and billing</h2>
      <ul>
        <li>Plans are billed monthly in advance through Stripe and renew automatically until cancelled.</li>
        <li>If your plan includes a free trial, you will be charged when the trial ends unless you cancel before then.</li>
        <li>Plan changes are prorated. You can cancel at any time; access continues until the end of the paid period.</li>
        <li>
          When a subscription ends, your QR codes and links are paused. Reactivating a plan restores them without
          reprinting.
        </li>
      </ul>

      <h2>Your content</h2>
      <p>
        You keep ownership of the business information and logos you upload and grant us permission to use them only to
        operate the service for you. You are responsible for having the right to use any logo you upload.
      </p>

      <h2>Availability and liability</h2>
      <p>
        We work hard to keep ReviewBoost available, but the service is provided &quot;as is&quot; without warranties.
        To the extent permitted by law, our total liability is limited to the amount you paid us in the 12 months before
        the claim.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. If changes are material we will notify you by email before they take effect.</p>

      <h2>Contact</h2>
      <p>
        {SUPPORT_EMAIL ? (
          <>
            Questions? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </>
        ) : (
          "Questions? Reply to any email you receive from ReviewBoost."
        )}
      </p>
    </SimplePage>
  );
}
