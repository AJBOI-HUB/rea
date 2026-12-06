import LegalPage from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { getSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "privacy", config, path: "/privacy" });
}

export default async function PrivacyPage() {
  const config = await getSiteConfig();
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      intro="How we handle information — plainly written, because a privacy policy you cannot understand protects nobody."
      updated="December 2026"
    >
      <h2>1. Our approach in one paragraph</h2>
      <p>
        {config.siteName} is designed so that we hold as little of your information as technically possible. The tools
        you use run inside your own browser. We do not require accounts, we do not sell data, and we do not build
        profiles of individual users. When advertising is enabled, our advertising partner may use cookies as described
        in section 6.
      </p>

      <h2>2. Information you give us voluntarily</h2>
      <p>
        If you contact us through the contact form or by email, we receive the name, email address, subject and message
        you provide. We use this information solely to respond to your enquiry, and we keep messages only for as long
        as needed to handle the conversation and for reasonable record-keeping. We do not add you to marketing lists
        and we do not share your message with third parties except where required by law.
      </p>

      <h2>3. Information your browser keeps (not us)</h2>
      <p>
        Several tools save your work in your own browser&rsquo;s local storage so you can return to it — for example a
        CV draft, business profile details for receipts and invoices, or your preferred currency. This data is stored
        on your device and is never transmitted to us. Clearing your browser data removes it entirely.
      </p>
      <p>
        Document tools (image-to-PDF, PDF merger, image compressor) process files entirely on your device. Your files
        are not uploaded, stored or transmitted at any point.
      </p>

      <h2>4. Server and usage data</h2>
      <p>
        Like virtually all websites, our hosting infrastructure processes standard technical logs (IP address, browser
        type, pages requested, timestamps) for security, abuse prevention and performance monitoring. If analytics are
        enabled, they are configured to respect your privacy and are disclosed in the admin-controlled configuration of
        this site. We do not attempt to identify individuals from these logs.
      </p>

      <h2>5. Legal basis and Nigerian data protection law</h2>
      <p>
        We process personal information in line with the Nigeria Data Protection Act 2023 (NDPA). Where we process
        personal data (for example, a contact message you send), we do so on the basis of your consent and our
        legitimate interest in responding to you. You have the right to access, correct and request deletion of
        personal information we hold about you, and to lodge a complaint with the Nigeria Data Protection Commission
        (NDPC).
      </p>

      <h2>6. Cookies and advertising</h2>
      <p>
        By default, this site sets no advertising or tracking cookies. If advertising is enabled (after network
        approval), third-party vendors, including Google, may use cookies to serve ads based on your prior visits to
        this or other websites. Google&rsquo;s use of advertising cookies enables it and its partners to serve ads to
        you based on your visit to our site and/or other sites on the Internet. You may opt out of personalised
        advertising by visiting <a href="https://www.google.com/settings/ads" rel="noopener noreferrer" target="_blank">Google Ads Settings</a>{" "}
        or <a href="https://www.aboutads.info" rel="noopener noreferrer" target="_blank">aboutads.info</a>. Third-party vendors and ad networks may
        also serve ads on our site, and their own privacy policies govern their use of cookies.
      </p>

      <h2>7. Children</h2>
      <p>
        Our services are not directed at children under 13, and we do not knowingly collect personal information from
        them. If you believe a child has sent us personal information, contact us and we will delete it.
      </p>

      <h2>8. Data security</h2>
      <p>
        We use HTTPS encryption in transit, restrict administrative access with server-side authentication, and apply
        the principle of minimal data retention. No method of transmission or storage is perfectly secure, but the
        architecture of this platform means the most sensitive data you handle with our tools (your documents and
        drafts) never reaches our servers at all.
      </p>

      <h2>9. Changes to this policy</h2>
      <p>
        If we make material changes to this policy we will update the &ldquo;last updated&rdquo; date above and,
        where changes are significant, announce them on the homepage. Questions? Email{" "}
        <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>.
      </p>
    </LegalPage>
  );
}
