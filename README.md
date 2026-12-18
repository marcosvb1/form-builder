# Form Builder

Build forms, surveys and quizzes with conditional logic and scoring, share each one by a public link, and review the responses as summaries, a table or a CSV.

Inspired by https://typeform.com

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Create, rename, duplicate and delete forms, and open, close or limit them by date, response count or one per browser.
- Build a welcome screen, eleven question types and several endings, reorder questions and preview the result.
- Add rules that jump to a later question or an ending based on earlier answers.
- Score answers, pick endings by score, recall answers in later text, and capture hidden fields from the link.
- Share a public link that shows one question at a time with progress, validation and keyboard navigation.
- See views, completion rate, average time, per-question summaries and every response, delete responses and download a CSV.
- Get each new response as a signed webhook, with a delivery log, or as an email to yourself.
- Draft a new form from a description with AI.

Left out: accounts and sign-in, which your Gateway handles; contacts and automations; research interviews; the integrations catalogue; themes and custom domains; payments, file uploads and video; partial responses and AI insights; templates and translations; embedding on other sites; plans and billing.

## Setup

```sh
pnpm install
pnpm dev                 # run locally, signed in as a test user
pnpm test                # unit tests
pnpm run deploy          # deploy behind your EveryApp Gateway
```

The app needs no secrets or settings of its own. Two optional features turn on when your Gateway has them, with `pnpm everyapp configure form-builder`:

- AI drafting: an OpenRouter key on the Gateway (`everyapp provider add openrouter`). Without it the "Draft with AI" button is hidden.
- Response emails: the Gateway's email capability. Without it the email switch stays off.

The checks in `checks/` run against a packaged release with the EveryApp runtime; they don't exercise a real model, mail provider or webhook receiver.

## Limitations

- Webhooks are tried once per response; a failed delivery is logged, not retried.
- One response per browser is kept with the browser's local storage, so a private window or another browser can respond again.
- Results summaries read up to the latest 5,000 responses.
