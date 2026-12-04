import { createFileRoute } from "@tanstack/react-router";
import { MarketingShell } from "@/components/marketing/MarketingShell";

const title = "Careers — Querix AI";
const description =
  "Explore data analyst and machine learning internships at Querix AI, where we build search and conversational shopping tools.";

const internships = [
  {
    title: "Data Analyst Intern",
    summary:
      "Use search and shopping data to understand what customers look for and where they struggle to find it.",
    responsibilities: [
      "Use SQL to analyze query trends, searches with no results, and differences across product categories.",
      "Check event data for missing or duplicate records and document how each metric is calculated.",
      "Build dashboards or reports that explain what changed and which issues the product team should investigate.",
    ],
    qualifications: [
      "Comfort with SQL joins and aggregations, plus experience analyzing data in Python or spreadsheets.",
      "Ability to build a clear chart and explain your findings, assumptions, and data limitations.",
    ],
  },
  {
    title: "Machine Learning Intern",
    summary: "Help improve which products Querix AI retrieves and how it ranks them for shoppers.",
    responsibilities: [
      "Build an evaluation set of shopping queries and label which catalog results match the shopper’s intent.",
      "Compare keyword and embedding-based retrieval, and test how ranking changes affect relevance and response time.",
      "Investigate misses such as wrong categories or ignored filters and document how to reproduce the results.",
    ],
    qualifications: [
      "Comfort writing Python and using notebooks or scripts to run reproducible experiments.",
      "Familiarity with basic model evaluation and an interest in search, natural language processing, or recommendation systems.",
    ],
  },
];

export const Route = createFileRoute("/careers")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: "https://querix.co/careers" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
  }),
  component: CareersPage,
});

function CareersPage() {
  return (
    <MarketingShell active="/careers">
      <div className="qx-container qx-section qx-careers">
        <h1>Careers at Querix AI</h1>
        <p className="qx-careers-intro">
          We build search and conversational shopping tools that help people find and compare
          products.
        </p>
        <section className="qx-careers-openings" aria-labelledby="internships-heading">
          <h2 id="internships-heading">Open internships</h2>
          <p>
            Email your résumé and a brief note about a relevant project. Tell us what you did and
            what you learned. Coursework and personal projects are welcome.
          </p>
          <div className="qx-feature-grid">
            {internships.map(({ title, summary, responsibilities, qualifications }) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{summary}</p>
                <h4>What you’ll do</h4>
                <ul>
                  {responsibilities.map((responsibility) => (
                    <li key={responsibility}>{responsibility}</li>
                  ))}
                </ul>
                <h4>What you’ll bring</h4>
                <ul>
                  {qualifications.map((qualification) => (
                    <li key={qualification}>{qualification}</li>
                  ))}
                </ul>
                <a
                  className="qx-button qx-button-small qx-button-outline"
                  href={`mailto:hello@querix.co?subject=${encodeURIComponent(`${title} Application`)}`}
                  aria-label={`Apply by email for the ${title} role`}
                >
                  Apply by email
                </a>
              </article>
            ))}
          </div>
        </section>
      </div>
    </MarketingShell>
  );
}
