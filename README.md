# NutriSave · Personal MVP 0.2

Mobile-first responsive website (not a mobile app). Bulgarian and Romanian UI; Bulgarian prices only, EUR. No registration/payment or domain yet. The public GitHub repository contains no secret or personal profile.

## Start on Windows

1. Revoke the OpenAI API key previously pasted into chat. Generate a replacement in the OpenAI console.
2. Open [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/srcbzohkophwpyodklcu/functions/secrets). Add `OPENAI_API_KEY` with the replacement, plus `NUTRISAVE_TEST_TOKEN` with a random value of at least 32 characters. To generate a random token locally: `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
3. Optional model overrides: `OPENAI_SEARCH_MODEL`, `OPENAI_MENU_MODEL`, `OPENAI_IMAGE_MODEL`. Default text model is gpt-6.2-sol; default image model gpt-image-2.6-flare. Actual project access and costs must be checked.
4. Clone: `git clone https://github.com/plamensve/NutriSave.git`, then `cd NutriSave`.
5. Launch `python -m http.server 8000 --bind 127.0.0.1 --directory docs`. Open http://localhost:8000 (or http://127.0.0.1:8000).
6. In Settings enter the personal test token (NOT the OpenAI key); press Check connection. It stays in tab memory only. Complete your profile and generate. Demo works without token; demo prices are deliberately not current.

## Architecture / security

- Static ES modules + CSS, no build step, no npm/CDN dependencies; decided to use the simplest stack for this prototype. No server hosting bill.
- Supabase Edge Function `nutrisave`: explicit token validation before all operations, no authentication accounts yet; RLS and revoked anon/authenticated grants on personal tables; private image bucket.
- The personal profile and weight log are kept in localStorage. Menu history is stored in PostgreSQL and accessible only to the token holder. Do not share token; shared token is not suitable for multiuser production.
- AI research uses Responses API web_search restricted to znamcenite.bg. It accepts only cited URLs from returned sources, selected retailers, known package mass and date ranges covering the shopping day; unknown costs stay unknown. Source URL presence is not independent proof of price accuracy. Check prices in store, locality, stock and loyalty restrictions.
- Menu model estimates raw-food nutrient values; deterministic code sums nutrients and rounds whole-package quantities, marks missing prices, daily deviations and over-budget plans. No certified nutrition database or mathematical global optimization yet. For adult nonmedical use only; always check allergens.
- Each distinct recipe can generate one image on demand; hashed recipes reuse cached WebP in a private bucket. AI images are illustrative. Signed URLs expire. Direct A4 PDF download in the browser, including all days, shopping groups, package prices, offer sources, every complete recipe and any already generated images. No paid PDF service. PDF pages are rasterized for Cyrillic/Romanian compatibility; browser print remains available for selectable text.
- Rate limit: 2 price-research attempts, 2 menu generation attempts and 8 new image attempts per UTC day, atomically in PostgreSQL. Token and image costs still apply. No hard monetary cap; configure OpenAI budgets/limits independently. Search and generation run in separate requests to stay within the 150s Free Edge limit; either call can still time out. Research drafts are private and purged on the next search after one hour. Select Monday as the week start.
- Secrets are set on Supabase, not in static browser assets or GitHub. `.env.example` is for optional local CLI testing only. Never commit `.env`.
- Supabase migration must only be applied once; the initial hosted schema has been applied separately. For local Supabase CLI use the repository migration and config.

## GitHub Pages (later, noncommercial personal test only)

In repository Settings > Pages, choose Deploy from a branch, main, /docs. The relative paths support both project subpaths and root domains. No rewrite or SPA fallback required (hash routing). Allowed origin is localhost or https://plamensve.github.io; update the allowlist if hosting elsewhere. Do NOT publicly enable a real commercial SaaS on GitHub Pages: its terms prohibit using Pages as free hosting for commercial SaaS/business. Move to a suitable host before launch. Do not publish personal records or tokens.

## Tests

`node --test tests/core.test.mjs` (Node 20+). Covers deterministic targets, shopping quantities, missing price handling and daily validation. Manual checks at 320/375/768/1440 px, keyboard navigation, BG/RO, print, server token rejection, API model availability, real source extraction and image generation are required before launch. Real AI calls need valid secrets and billing.

## Roadmap

Replace personal test token with Supabase Auth email OTP/Resend after domain; migrate data to per-user RLS ownership, consent/export/delete controls, authenticated rate limits, secure cross-device history, trusted nutrition database, meal substitution, pantry inventory and Romania price adapter. Validate commercial data usage permissions and hosting policy before public launch.
