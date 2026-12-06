import LegalPage from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { getSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "disclaimer", config, path: "/disclaimer" });
}

export default async function DisclaimerPage() {
  const config = await getSiteConfig();
  return (
    <LegalPage
      eyebrow="Legal"
      title="Disclaimer"
      intro="What our tools are — and what they are not. Please read before relying on any result."
      updated="December 2026"
    >
      <h2>General information only</h2>
      <p>
        All content and tools on {config.siteName} are provided for general information and convenience. They do not
        constitute financial, tax, legal, accounting or professional advice, and no professional relationship is
        created by using them.
      </p>

      <h2>Financial calculators</h2>
      <p>
        The loan, savings, VAT, markup, discount and profit calculators apply standard published formulas to the
        figures you enter. Real-world results may differ because lenders, tax authorities and businesses apply
        additional fees, rounding rules, insurance requirements, day-count conventions, levies or exemptions not
        modelled here. VAT rates and their effective dates change over time; the presets in our tools are provided for
        convenience with their dates stated, but you must confirm the correct current rate with the relevant authority
        (for Nigeria, the Federal Inland Revenue Service) before filing or invoicing.
      </p>

      <h2>Generated documents</h2>
      <p>
        Receipts, invoices, CVs, cover letters and bios produced by our tools are templates laid out with the
        information you supply. They are not reviewed by us and carry no certification of their content. You are
        responsible for the accuracy of the information you enter and for ensuring the document meets any legal or
        industry requirements that apply to your situation.
      </p>

      <h2>External links and advertising</h2>
      <p>
        We link to third-party websites and, when advertising is enabled, display advertising from third-party
        networks. We do not control and are not responsible for the content, accuracy or practices of third parties.
        Inclusion of an advertisement does not imply endorsement.
      </p>

      <h2>Availability and errors</h2>
      <p>
        Tools are tested carefully but are provided &ldquo;as is&rdquo; without warranty of any kind. If a result
        looks wrong, please verify it independently and <a href="/contact">report it to us</a> so we can fix it for
        everyone.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the fullest extent permitted by law, {config.siteName} and its team accept no liability for any loss or
        damage arising from use of, or reliance on, the tools or content of this website.
      </p>
    </LegalPage>
  );
}
