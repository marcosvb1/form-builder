import { defineEveryApp } from "@every-app/sdk";

export default defineEveryApp({
  id: "form-builder",
  name: "Form Builder",
  description:
    "Build forms, surveys and quizzes with logic and scoring, share them by link and review the responses.",
  access: "everyone",
  resources: {
    d1: ["DB"],
  },
  // Respondents are usually not members: the form page and its submit
  // endpoint are open, plus the built assets the page loads.
  // Each checks the form is open itself (src/server/respond.ts).
  public: [
    { path: "/f/:slug", methods: ["GET"] },
    { path: "/f/:slug/submit", methods: ["POST"] },
  ],
  publicAssets: ["/assets/**", "/icon.svg"],
  providers: [
    {
      id: "openrouter",
      why: "Drafts a new form from a description.",
      docs: "https://openrouter.ai/settings/keys",
    },
  ],
  capabilities: {
    email: {
      access: "write",
      why: "Emails a form's owner when it gets a response, if they turn that on.",
    },
  },
  features: {
    openanalytics: {
      name: "Visits from OpenAnalytics",
      why: "Shows each form's visitors, starts, sources and devices on its Results, read from the organization's OpenAnalytics site.",
      secrets: [
        {
          name: "OPENANALYTICS_READ_KEY",
          how: "The same value as the Data Connector's READ_API_KEY: reads go through data-connector.<gateway host>/api/openanalytics.",
        },
      ],
    },
    drafting: {
      name: "AI drafting",
      why: "Drafts a new form from a description.",
      providers: ["openrouter"],
    },
    email: {
      name: "Response emails",
      why: "Emails a form's owner when it gets a response, if they turn that on.",
      capabilities: ["email"],
    },
  },
});
