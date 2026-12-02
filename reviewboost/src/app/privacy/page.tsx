import type { Metadata } from "next";
import { SimplePage } from "@/components/marketing/simple-page";
import { SUPPORT_EMAIL } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <SimplePage title="Privacy policy" subtitle="What we collect, why, and the choices you have.">
      <p>
        ReviewBoost (&quot;we&quot;) provides QR codes and review links that help businesses invite customers to leave
        Google reviews. This policy explains how we handle information for business owners who use ReviewBoost and for
        customers who scan a ReviewBoost code.
      </p>

      <h2>Business owners</h2>
      <ul>
        <li>
          <strong>Account information:</strong> your name, email address and password (stored securely as a hash by our
          authentication provider).
        </li>
        <li>
          <strong>Business information:</strong> business name, type, location label, Google review link and the logo
          you upload.
        </li>
        <li>
          <strong>Billing:</strong> payments are processed by Stripe. We store your Stripe customer and subscription
          identifiers and plan status. We never see or store your full card number.
        </li>
      </ul>

      <h2>Customers who scan a code or open a review link</h2>
      <p>
        When someone opens a ReviewBoost code or link we record the time, whether it was a QR scan or link click, and a
        general device category (mobile, tablet or desktop). To ignore repeated visits we compute a salted hash of the
        visitor&apos;s IP address and browser that changes every day. We do not store IP addresses, do not set cookies on
        visitors, and do not build profiles of individuals. Visitors are then sent straight to the business&apos;s Google
        review page, where Google&apos;s own privacy policy applies.
      </p>

      <h2>How we use information</h2>
      <ul>
        <li>To provide the service: generating codes, redirecting visitors and showing your analytics.</li>
        <li>To manage your subscription and send essential account emails (such as password resets).</li>
        <li>To keep the service secure and prevent abuse.</li>
      </ul>
      <p>We do not sell personal information and we do not use it for advertising.</p>

      <h2>Service providers</h2>
      <p>
        We rely on Supabase (database, authentication and file storage), Stripe (payments) and Vercel (hosting). They
        process data on our behalf under their own security and privacy commitments.
      </p>

      <h2>Cookies</h2>
      <p>
        We use only the cookies needed to keep business owners signed in. We do not use advertising or third-party
        tracking cookies.
      </p>

      <h2>Retention and deletion</h2>
      <p>
        We keep your data while your account is open. You can delete your account at any time from Settings, which
        permanently removes your profile, businesses, logos and analytics and cancels any active subscription.
      </p>

      <h2>Contact</h2>
      <p>
        {SUPPORT_EMAIL ? (
          <>
            Questions about privacy? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </>
        ) : (
          "Questions about privacy? Contact us through the email address associated with your account's receipts."
        )}
      </p>
    </SimplePage>
  );
}
