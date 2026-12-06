import LegalPage from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { getSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "terms", config, path: "/terms" });
}

export default async function TermsPage() {
  const config = await getSiteConfig();
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of Service"
      intro="The ground rules for using AJTOOLS Nigeria — short, fair and readable."
      updated="December 2026"
    >
      <h2>1. Acceptance</h2>
      <p>
        By accessing or using {config.siteName} (&ldquo;the Service&rdquo;), you agree to these Terms of Service. If
        you do not agree, please do not use the Service.
      </p>

      <h2>2. What the Service provides</h2>
      <p>
        The Service provides free, advertising-supported online utilities: calculators, generators, converters and
        document tools. All tools are provided for lawful personal and business use. You do not need an account to use
        them, and no payment is required.
      </p>

      <h2>3. Acceptable use</h2>
      <ul>
        <li>Use the tools for lawful purposes only. Do not use them to create fraudulent documents or deceive anyone.</li>
        <li>Do not attempt to disrupt, overload, reverse-engineer for malicious purposes, or gain unauthorised access to the Service or its administrative areas.</li>
        <li>Do not systematically scrape, republish or resell the Service or substantial parts of it without written permission.</li>
        <li>Do not upload malicious content through any interactive feature.</li>
      </ul>

      <h2>4. No professional advice</h2>
      <p>
        Calculators and generators produce estimates and formatted outputs based on the values you supply. They are not
        financial, tax, legal or professional advice. Verify important figures with an qualified professional before
        relying on them. See our <a href="/disclaimer">Disclaimer</a> for details.
      </p>

      <h2>5. Your content</h2>
      <p>
        You retain all rights to content you create or process with the Service (CVs, receipts, invoices, documents and
        images). Because processing happens in your browser, we generally never receive that content at all. You grant
        us no licence over it beyond what is technically required to display your own work back to you.
      </p>

      <h2>6. Intellectual property</h2>
      <p>
        The Service&rsquo;s name, design, code and content are owned by {config.siteName} or its licensors. Output you
        generate (your PDF, your receipt, your QR code) is yours to use freely, including commercially.
      </p>

      <h2>7. Availability and changes</h2>
      <p>
        We aim for high availability but provide the Service &ldquo;as is&rdquo; and &ldquo;as available&rdquo;,
        without warranties of any kind, express or implied. We may add, change, suspend or remove tools or features at
        any time. We may update these Terms; continued use after an update constitutes acceptance.
      </p>

      <h2>8. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by applicable law, {config.siteName} shall not be liable for any indirect,
        incidental or consequential damages, or for any loss of data, profits or opportunity arising from your use of
        the Service. Nothing in these Terms excludes liability that cannot be excluded under Nigerian law.
      </p>

      <h2>9. Governing law</h2>
      <p>
        These Terms are governed by the laws of the Federal Republic of Nigeria. Disputes will be resolved in the
        courts of Nigeria, unless applicable law grants you the right to resolve them elsewhere.
      </p>

      <h2>10. Contact</h2>
      <p>
        Questions about these Terms? Email <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a> or use the{" "}
        <a href="/contact">contact page</a>.
      </p>
    </LegalPage>
  );
}
