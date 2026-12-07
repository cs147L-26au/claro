# Claro

An Expo SDK 58 app for small-business decisions, built from the Claro mid-fi prototype's cream, teal, and muted factor palette.

## Run the app

Use **Node 22.23.3** (`nvm use`), then:

```sh
npm ci
npm run dev
```

`npm run dev` starts both the recommendation API and Expo Go on matching LAN addresses. Keep the phone and computer on the same Wi-Fi, then scan the QR code using an SDK 58-compatible Expo Go app. Press `w` in that terminal for the browser preview. Stop previous API/Expo terminals first if their ports are already occupied. `npm start` and `npm run web` still start only Expo; they require `npm run api` in a separate terminal. Sign in once to access the app. Tasks, saved decisions, and priorities use your Supabase account and the configuration below.

## What works

- **Home:** upcoming decision reviews, due-item count, task shortcuts, and decision-set navigation. Starts with an honest empty state; no seeded records.
- **Tasks:** describe the decision, review task-specific priorities on one page, then continue to a researched recommendation. Accepted plans stay linked to their original tasks so the recommendation, contacts, specifications, and daily actions can be reopened.
- **Decisions made:** the Tasks page previews the three latest saved choices. Tap the green list or **View all** to open a dated, one-line timeline, newest first. Both lists include archived decisions and use the original saved time, so later edits do not reorder history. Each timeline row opens the full decision or its accepted task plan.
- **Setting Priorities:** account-wide and per-task weights; independent Low/High sliders update a proportional color donut; add, rename, describe, or remove factors (2–8); reset to recommended; saved-task edits save automatically, while universal edits use an explicit save.
- **AI priorities:** onboarding starts Find your balance after the owner shares their first business explanation. The editable starting suggestions are carried into the plan and save only with the owner’s confirmation. The Priorities page revisits suggestions using the saved business story/goals, or sends owners who have not shared a story back to onboarding. New tasks start from account priorities and can be customized. Suggestions require a model-provider key; failures leave the current values available.
- **Decisions:** a researched recommendation and concrete action plan, an official learn-more link, relevant resources, and practical next steps. Explanatory questions and business decisions (including business-structure questions) do not have to involve buying a product or choosing a supplier. Missing essential details prompt short clarification questions. Accepting a plan saves a decision with its priority snapshot and adds its actions to Calendar. Manual decision creation, search, filtering, editing, archiving, and review dates remain available.
- **Calendar:** dated action items with the details, contacts, and links needed to complete them. **Add plan to calendar** opens the calendar with a confirmation banner; actions can be completed or reopened there.
- **Comparison:** score two options against saved priorities, see weighted scores, then carry your chosen option and reasoning into the decision form. This is a manual scoring tool, not an LLM recommendation.

Supabase is the source of truth for tasks, decisions and their original priority snapshots, saved recommendation plans, calendar actions, options, and universal/task priorities. Only the Auth session and an optional legacy-import marker remain in local storage; unsaved form drafts are temporary. The initial priority request does not create a task. **Continue to decision** saves the new task and its reviewed custom priorities together before opening the recommendation page. A ready recommendation saves as a draft; calendar actions are created only when the user accepts it. Account data refreshes on navigation, app foreground/browser focus, saves, and explicit refresh. Writes require a connection and report failures. Review dates appear in Home; push notifications are not scheduled.

## Add a task: details → priorities → decision → calendar

1. Open **Tasks → Add task**. Enter a decision name and description, then tap the calendar field. **By a date** selects one deadline; **Finish between** selects an inclusive earliest/latest completion window; **No deadline** keeps timing open. Dates are selected by tapping calendar days, with month navigation and range highlighting, never typed. The same picker is used when editing tasks. The end date is saved in `due_date`; a range is saved as a readable `Preferred completion window: YYYY-MM-DD to YYYY-MM-DD.` constraint at the end of the task description, preserving it in existing account writes and plan snapshots without a schema migration. Editing separates that constraint back into the picker. The schedule chooses a start date that places the final day inside the completion window; work may start earlier, and short plans are shifted rather than padded to fill the window.
2. Optionally tap **Edit priorities**. The task starts with your account priorities; vertical sliders set independent importance from Low to High. The color donut updates proportionally. Use **Add or remove factors** to customize the task, or leave it following universal priorities.
3. Tap **Help me make a decision**. Claro saves the task and any custom priorities, then opens the recommendation page. Duplicate taps are blocked; failures leave the form available to retry.
4. The recommendation page reuses a matching saved plan or researches a new one. Going back and continuing again updates the same task instead of creating another. Changing the completion window changes the saved input and requires a fresh recommendation.
5. Review the specific choice, official **Learn more** link, contact information, and expandable specifications/rationale. Each day lists practical actions with relevant details and links. The plan chooses the shortest realistic duration from **1–30 days**, rather than always assuming seven, and must fit the task deadline. Questions still produce a practical decision or preparation plan: each action specifies the work, required inputs, and an observable result. Official guidance can replace supplier contacts when appropriate; reading alone is not the plan. Saved, unaccepted drafts offer **Generate a new plan** to explicitly request fresh research; reopening a saved draft does not make another AI call. If location, requirements, or other essential details are missing, answer the short clarification questions before requesting the recommendation again.
6. Tap **Add plan to calendar** when satisfied. One Supabase transaction creates the decision and every dated action, then marks the saved plan accepted. The calendar opens on the start date with a “task has been added” banner. Repeated taps or a retry return the same receipt without duplicating actions. The original task stays in Tasks; reopening it shows the accepted recommendation, specifications, contacts, and schedule.

The recommendation request uses two model calls: OpenAI web research followed by structured plan formatting. Formatting constrains URLs to the retrieved source list and bounds text lengths and list sizes; the server assembles citations from referenced research URLs before validating the full plan. Legal and tax topics request official sources and distinguish general explanations from personalized choices that need more facts. Calls begin only after an explicit **Continue to decision**, **Get my recommendation**, clarification submission, or retry. Reopening a matching saved plan, adjusting its start date, retrying its Supabase save, and accepting it do not call the model. The database rejects acceptance if the task details or effective priorities changed, or if the selected start date would push the schedule past its deadline.

Existing tasks also offer **Continue to decision** directly on the details form. It saves the current details, keeps the existing effective priorities, and opens the recommendation flow without requiring a visit to the priority editor. A matching saved draft reopens without another model request; use **Generate a new plan** for fresh research. Accepted plans use **Save & view plan**. Marking a task complete or to do still returns to Tasks.

## Supabase setup: login, tasks, decisions, and priorities

1. Copy `.env.example` to `.env` (or add these entries to your existing `.env`):

   ```dotenv
   EXPO_PUBLIC_SUPABASE_URL=https://hexdjlxqcrodaugntwlw.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-project-anon-or-publishable-key
   ```

   Only the public client key belongs in Expo. Never use a service-role/secret key. The key is deliberately absent from source control. Restart Expo after changing environment variables.

2. Apply migrations in filename order. For a new, empty project, paste the entire **`supabase/setup.sql`** into its SQL Editor and click **Run** once. This generated file wraps all migrations in one transaction. Regenerate it with `node scripts/prepare-supabase.mjs` after schema edits. Alternatively, use the Supabase CLI:

   ```sh
   npx supabase init  # only if you have not initialized CLI config locally
   npx supabase login
   npx supabase link --project-ref hexdjlxqcrodaugntwlw
   npx supabase db push
   ```

   The first migration creates priority tables and minimal task/option contracts, enables RLS, installs atomic priority saves, and seeds default universal priorities. The second adds task notes/dates/completion, decisions, snapshot validation, and an account-bound save/import RPC. The third (`202611190001_task_priority_defaults.sql`) adds task priority defaults and atomic task creation. The fourth (`202611190002_post_decision_tasks.sql`) adds dated calendar actions. Those first four migrations were previously applied through SQL Editor to project `hexdjlxqcrodaugntwlw`.

   **Decision-plan migration applied:** the project member confirmed running `supabase/migrations/202611200001_task_decision_plans.sql` in the configured project. A subsequent read-only, zero-row API request recognized the plan table and returned the expected anonymous-access denial (`42501`). This migration adds `task_decision_plans`, draft persistence, and atomic plan acceptance; do not rerun it or the combined one-time setup on this project. It requires all four earlier migrations. Live authenticated-role draft saving and calendar acceptance were verified in a rolled-back transaction on December 6, 2026, after applying the flexible-window migration below. The public app key cannot apply SQL. SQL Editor setup does not record CLI migration history: if switching to CLI deployment, repair only migrations confirmed as already applied before using `db push`.

3. Enable email/password Auth in Supabase and restart Expo. **The app opens at login before any tab, task, or decision can be accessed**, including through a deep link. Sign in or create an account, and confirm email if required. Session restoration persists across launches. Home’s Account icon opens refresh, sign-out, and optional import. Signing out removes protected route history and account state. No anonymous account or local-data fallback is created.

**Account data and existing records.** The repo originally stored tasks and decisions under `@claro/data/v1`. After signing in, **Home → Account → Import into this account** can copy those older tasks and decisions to Supabase. It previews counts, preserves existing cloud records and decision snapshots, leaves the original device copy untouched, and records a local completion marker. It does not overwrite universal priorities or silently attach device data to whichever user happens to sign in first. All new saves use Supabase directly.

**Contracts and scope.** Tables use text task/decision/option IDs to support the existing `uid()` format and UUID strings. `tasks` contains `id, user_id, title, notes, due_date, done`; `decisions` stores the decision model with snake_case dates/timestamps. `task_decision_plans` stores the input snapshot, exact priorities, complete recommendation, and acceptance receipt for an originating task. Owner-only reads and RPC-only writes protect this record; accepted plans cannot be overwritten with a new draft. `options(id, task_id, name, ratings jsonb)` remains available for independently supplied candidates and manual scoring. The researched decision flow does not need prepopulated options. The manual comparison still reads cloud universal priorities and saves through the decision form.

`factor` is the stable factor ID (`cost`, `quality`, etc.), not its editable name. Priority tables also store `name`, `description`, `color`, and order to preserve edits across devices. Task priority rows include `excluded` for removed factors and `inherited` for the starting copy of universal factors. A database trigger stores that copy on every new task, including plain inserts from teammate code. Inherited rows are not overrides: the effective set still follows current universal values. Saving custom priorities replaces the copy with explicit overrides. Reverting removes overrides and resumes universal inheritance; an empty set also means universal. Task custom saves store the displayed set with explicit exclusions, so its weights win for those factors; new universal factors fall back and the merged set is renormalized to 100. The shared store loads universal factors from Supabase for the existing manual comparison and new decision snapshots. Task recommendation consumers should call `getEffectivePriorities(taskId)` to include task-specific overrides.

```tsx
import { supabase } from './src/lib/supabase';
import { useUniversalPriorities, useTaskPriorities, useRankedOptions } from './src/lib/priorities/hooks';
import { getEffectivePriorities, rankOptions, invalidatePriorities } from './src/lib/priorities';

// In screens beneath AuthProvider and Expo Router:
const universal = useUniversalPriorities(); // priorities, save(Factor[]), loading, error, refresh
const task = useTaskPriorities(taskId);     // priorities = effective Factor[], mode, save, revertToUniversal
const ranking = useRankedOptions(taskId);   // data = RankedOption[], loading, error, refresh

// From task / options integration code:
const factors = await getEffectivePriorities(taskId);
const choices = await rankOptions(taskId);
// choices: { id, name, ratings, score, rank, is_recommended, reason, trade_off }[]
// After the options team persists new candidates/ratings:
invalidatePriorities();
```

Use `<TaskPrioritiesEntry taskId={task.id} />` from `src/components/TaskPrioritiesEntry` on a task detail screen, or navigate to `/task/<id>/priorities`. New and saved tasks use the same `TaskPriorityCard`, factor picker, and independent Low/High sliders. **Continue to decision** opens the recommendation page without a second priority editor. Saved task sliders and factor-list edits save automatically after a short pause. Reset restores the task balance loaded when the editor opened. Back waits for pending saves; failed writes stay visible with a retry action. Saves invalidate mounted priority hooks; returning to a screen also refreshes them. External changes are read on refocus or explicit refresh (no Realtime publication is assumed).

**Task-creation integration.** A task represents the decision to make; `title` is its name and `notes` is its description. The new-task UI passes the reviewed factors to the atomic-save API. Other callers can omit custom factors to inherit universal priorities:

```ts
import { createTaskWithPriorities, getEffectivePriorities } from './src/lib/priorities';

// Omit customFactors to follow universal; provide a complete 100-point set to customize.
const taskId = await createTaskWithPriorities(taskDraft, customFactors, session.user.id);
const factors = await getEffectivePriorities(taskId);
// The decision page uses the saved details and factors for its explicit request.
```

`generateTaskDecisionPlan` in `src/lib/ai.ts` calls the research/plan endpoint. `saveDecisionPlan` and `acceptDecisionPlan` in `src/lib/decision-plans.ts` persist the draft and accept it through account-bound Supabase RPCs. The saved input key allows reopening an unchanged plan without repeating research. Acceptance uses the saved priority snapshot, keeps the originating task linked, and never replaces its description with the plan JSON.

**Calendar and post-decision tasks.** `/calendar` replaces the Decision tab; saved decision history remains at `/decisions`, accessible from Home. Ordinary `tasks` are decisions to make. Follow-ups live separately in `post_decision_tasks`, linked to a saved `decisions` row. Apply `supabase/migrations/202611190002_post_decision_tasks.sql` once to existing projects with the first three migrations; do not rerun the combined setup. This fourth migration was also applied successfully through SQL Editor to the configured project; include `202611190002` when repairing CLI history. The new table has RLS and a composite foreign key to enforce same-account decision ownership. Calendar supports month/day selection, dated follow-up creation, and completion/reopening. Home groups follow-ups by decision in an expandable checklist, ordered by their suggested start day. Checkboxes save completion to the same account-scoped records used by Calendar; completed titles remain crossed out and can be reopened. Each group initially shows its first task card with cards peeking out underneath. Tapping a task card unfolds all of its decision’s task cards in day order into one continuous scrollable list, without pagination. Only one decision stack opens at a time. Tapping a card again gathers it back with animation; checkboxes remain independent. There is no separate fold/expand button or changing-height toolbar. Calendar and the detailed plan use the same animated stack, with descriptions and resource links kept on the cards. Each stack starts folded and keeps its first card in place while opening or closing. Individual task details do not expand on Home; View full plan opens the detailed plan.

The decision flow's acceptance RPC writes the decision and all `post_decision_tasks` together. Action dates use the selected local start date plus the plan's day offset. Every action keeps its full details and resource information; oversized action notes are rejected rather than truncated. The plan retains the complete recommendation, specifications, assumptions, and sources. Home and Calendar refresh after acceptance. `usePostDecisionTasks(startDate?, endDate?)` supplies account-scoped reads and completion updates. Manual follow-up creation is still supported through Calendar and `createPostDecisionTasks` in `src/lib/followups.ts`.

Priority editors show a centered donut above vertical sliders, with a matching color for each factor and Low/High endpoints. Ratings remain independent internally: moving one slider never moves the others. Donut segments use each rating divided by the sum of ratings; an all-zero set shows a neutral empty ring. The chart, sliders, factor editing, suggestions, and saved previews show no numeric weights or percentages. Saved previews keep two columns and the decision name in the middle.

**Saved task priorities.** The history button at the top right of the Priorities tab opens `/saved-priorities`. It shows two tappable task chart cards per row, including completed tasks, with search and All / Custom / Completed filters. Cards omit legends and status text, and use an unboxed “View task priorities” caption. Each whole card links to the task editor. Donut charts have no center total. It displays the latest saved effective balance, not a revision history; universal tasks follow the current universal weights. `getSavedTaskPriorities()` and `useSavedTaskPriorities()` read account-scoped, paginated collections and reuse the same merge function. No new tables or migration are needed.

**Ratings contract.** `options.ratings` is a JSON object keyed by stable factor ID, e.g. `{"cost": 90, "quality": 70}`. Every rating uses **0–100, higher is better**, including cost (affordability/value, not raw currency). Missing/non-numeric ratings count as zero and are disclosed in the trade-off; numeric ratings clamp to the range. Renaming a factor keeps its ratings; a newly added factor requires new ratings from the options team. Scores use normalized effective weights; ties break by ascending option ID. Rank uses full precision; displayed scores round to two decimals. Exactly three results are returned, or all results if there are fewer than three. Only the first is recommended. Empty options return `[]`.

`rankOptions` reads all candidate pages and **returns results without mutating options**. Teammates can present them in their choice flow or persist them if they own the relevant columns. `mergePriorities` and `scoreOptions` are pure functions in `src/lib/priorities/logic.ts`; `createPriorityService(client)` exposes a typed, injectable data layer. Save complete 100-point sets through the exported functions/RPC, not direct table writes. The RPC checks Auth/ownership, validates the total and metadata, serializes account writes, and replaces the set atomically. A failed save retains the previous set. Concurrent complete saves use last committed save wins.

**Flexible plan schedules (version 2).** New plans aim for 3–5 meaningful actions (at most 8) across up to 6 suggested work windows, with gaps allowed. Plans can span 1–90 calendar days; each window stores `day` and `endDay`, and each action includes an active-effort estimate and any waiting/dependency guidance. The prompt accounts for reply delays, weekends, delivery/approval waits, and realistic trial duration instead of requiring daily work or assuming Monday starts. Sustainable pacing defaults to 2–3 short work sessions per week, task-free days, and no assumed weekend availability; a date window is a choice of when to do one action, not daily work. Hard deadlines still constrain the whole plan. Dates are estimated windows, not guaranteed responses, and the app does not automatically reschedule work when someone replies late. Existing saved plans retain their original steps and dates. Calendar highlights the full action window; the existing follow-up `due_date` is its start anchor, while the complete window persists in the saved plan JSON.

**Flexible scheduling migration deployed:** [`supabase/migrations/202612020001_flexible_plan_windows.sql`](supabase/migrations/202612020001_flexible_plan_windows.sql) was applied to project `hexdjlxqcrodaugntwlw` through SQL Editor on December 6, 2026. The old database validator required an entry for every day and rejected valid version 2 plans with “The decision plan is incomplete. Please generate it again.” The migration replaces two validation/notes helpers without deleting records, altering ownership policies, or rescheduling existing plans. Local PGlite tests passed. A live transaction using a synthetic account and the `authenticated` role saved a 14-day plan with windows 1–3, 7–10, and 11–14, accepted it, and verified three calendar actions on December 6, 12, and 16 with effort notes preserved. The transaction was rolled back; a subsequent query confirmed no debug task remained and helper execution stayed private. Existing unsaved plans can use **Retry saving recommendation** without regeneration or an API restart. For another existing project, apply this migration before enabling version 2 generation; do not run the combined `supabase/setup.sql`.

**Verification.** `npm test` includes pure scoring/allocation tests, typed Supabase client tests with mocked HTTP, and a real PostgreSQL engine (PGlite) test of the migration, signup defaults, RLS, forged ownership, atomic failure rollback, and revert. PGlite supplies a small test-only stand-in for Supabase's `auth.users` and `auth.uid()`. Account tests also cover task completion, decision archive/snapshot persistence, safe repeat imports, account switching, queued writes, pagination, and failed-save recovery. No unit test uses production credentials or writes to the remote project. Also run `npm run typecheck` and `npm run build`. For device QA after setup: sign in → edit/save universal weights → reopen → create a task → customize and update ranking → remove/rename/add a factor → reset → revert to universal → switch accounts and verify isolation. Current automated coverage also checks independent slider ratios, zero-rating charts, calendar selection and range persistence, completion-window validation, and voice transcription upload/error/cancellation behavior. `node --env-file=.env scripts/check-supabase.mjs` checks table contracts with zero rows and never prints keys. Physical microphone permission and recording still require device QA.

References: [Supabase React Native Auth](https://supabase.com/docs/guides/auth/quickstarts/react-native), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Connect the LLM API

**Industry-aware onboarding:** the opening question and quick replies follow the industry selected on the business-details page, including custom industry text. Changing those details refreshes an untouched opening without discarding a conversation already underway.

**Voice onboarding:** the planning chat has a **Talk about your business** button. Tap it to grant microphone access and record up to one minute, then **Stop & transcribe** (or let the one-minute limit stop it). The transcript is appended to the message box for review and editing; it is sent to the chat only when you tap **Send**. Cancel during recording discards it without uploading it. Failed transcription can be retried without recording again, or you can keep typing. Voice input uses `expo-audio`, which is included in Expo Go, so continue starting the app with `npx expo start`. The running Node API must be restarted after pulling the voice endpoint. `OPENAI_API_KEY` stays on the server; `OPENAI_TRANSCRIPTION_MODEL` optionally overrides the default `gpt-transcribe`. The server forwards audio to OpenAI in memory and does not save audio or transcripts to Supabase. Guided chat still runs locally, but its optional voice input uses the same online transcription service. Browser microphone access requires localhost or HTTPS.

**Provider selection:** task-specific and universal priority suggestions use OpenAI with `OPENAI_MODEL=gpt-4.1-mini` when `OPENAI_API_KEY` is set. Otherwise those priority routes use `GROQ_API_KEY` with `GROQ_MODEL=openai/gpt-oss-20b`. When both keys are present, OpenAI wins; provider errors do not trigger a silent fallback. The researched decision-plan route requires OpenAI. It first uses `OPENAI_RESEARCH_MODEL=gpt-4.1-mini` with the Responses API's web-search tool, then `OPENAI_MODEL` to format and validate the recommendation and schedule. These model settings are server-only.

**Supabase and AI use separate keys.** The Supabase project URL and anon/publishable key connect the app to authentication and stored data; they do not authorize model requests. Provider keys stay on the Node server. Supabase [Edge Functions can call a model provider](https://supabase.com/docs/guides/ai/examples/openai) with a server-side provider key, but this repo has not deployed an Edge Function for this flow. The connection is **Expo app → Node API → model provider**, with tasks, priorities, recommendation drafts, and accepted plans persisted separately in Supabase.

1. Use your own OpenAI API key for the complete decision flow. A [Groq Console](https://console.groq.com/keys) key supports the priority-suggestion routes only. Keep provider keys in the ignored local environment file and out of source control.
2. Add `OPENAI_API_KEY`, `OPENAI_MODEL=gpt-4.1-mini`, and `OPENAI_RESEARCH_MODEL=gpt-4.1-mini` to your existing `.env`, using `.env.example` as a guide. If starting fresh, copy the example first. Preserve your Supabase configuration. The OpenAI project needs access to the chosen models and web search, with available usage quota. Apply the decision-plan migration before using saved recommendations and acceptance.
3. Run the server in one terminal:

   ```sh
   npm run api
   ```

4. In another terminal, run `npm start` (phone) or `npm run web` (browser).
5. Open **Tasks → Add task**, enter the decision details, and tap **Help me make a decision**. Review the priorities, then tap **Continue to decision** to request the recommendation. Review the choice and schedule, then **Add plan to calendar** to accept it.
6. For business-wide suggestions, the existing **Priorities → Help me set priorities** assistant remains available: describe the business, request a suggestion, review **Use this suggestion**, then **Update priorities**.

Provider keys exist only in the Node server. Never prefix a provider key or research-model setting with `EXPO_PUBLIC_`, or place credentials in app source. `EXPO_PUBLIC_API_URL` is just the public server address. The initial priority request sends the decision name, description, and optional deadline. Decision research additionally sends the selected factors and weights, start date, and any clarification answers. The universal-priorities assistant sends its entered business context and current factors. These routes do not send the account's task or decision history.

`POST /api/decision-priorities` accepts `{ title, description, dueDate }` (`dueDate` is an empty string when omitted in the form) and returns `{ summary, factors: [{ id, name, description, weight, reason }] }`. The server and client validate 3–6 unique criteria, bounded text, integer weights, and a total of exactly 100 before displaying them. Colors come from the app palette. The existing `POST /api/priorities` route continues to validate matching supplied factor IDs. AI summaries and reasons stay in the unsaved review state; the confirmed task and factor names, descriptions, colors, and weights are persisted through the existing Supabase contract.

`POST /api/decision-plan` accepts `{ title, description, dueDate, startDate, factors, context }`. It performs one web-research call and one structured-formatting call, returning either a ready recommendation with a 1–30-day schedule or up to three clarification questions. The formatter uses separate ready/clarification schemas with bounded fields and selects source IDs from the research. The server resolves those IDs to exact retrieved URLs and builds the unique source list. Email and phone contacts must appear in the research or user-supplied details. The shared parser validates every plan field, source relationship, consecutive day, and action-note size. It rejects an incomplete or unsupported result rather than replacing it with a sample supplier. Customer-facing text uses Claro's voice, including “Our recommendation.”

Automated provider tests use mocked responses. In user-authorized live checks, task priorities returned four factors totaling 100% in 4.9 seconds and passed the app parser. One researched decision request was rejected for unverified contact information; a second returned a ready supplier recommendation, two sources, and a three-day schedule in 14.9 seconds. These checks did not save account data or accept calendar actions. URL-resolution and cancellation regressions pass, as does typechecking; physical-device generation and Supabase acceptance remain separate checks. `GET /health` reports the selected priority provider/model and whether a key is configured; it does not validate the key, research access, or reveal credentials.

### On a physical phone

Use `npm run dev` to detect the computer's LAN address and start both servers together. It sets the app's public API address and the allowed browser origin for this session. Restart the command after changing networks. If several network interfaces are available, `CLARO_DEV_HOST=your_computer_ipv4 npm run dev` selects the address explicitly.

For separate API and Expo terminals on trusted Wi-Fi:

```dotenv
API_HOST=0.0.0.0
EXPO_PUBLIC_API_URL=http://localhost:8787
```

In development, a loopback or private API address follows the current local browser hostname or Expo LAN host, preserving the API port and path. This prevents an old Wi-Fi address from remaining in use after the computer changes networks. Explicit remote URLs and production builds are unchanged. `localhost` still means the phone itself outside this development resolution; an Expo tunnel cannot supply the separate API's address, so tunnel sessions need an explicitly reachable API URL.

Restart the API after changing its host, and fully reload the app in Expo Go after changing its public API address. Keep the phone and laptop on the same Wi-Fi. Opening `http://YOUR_COMPUTER_LAN_IP:8787/health` in the phone's browser checks the connection without calling a model. Add the exact LAN browser origin to `ALLOWED_ORIGINS` when opening the web app through that address; `npm run dev` does this at startup.

The API verifies the signed-in user's Supabase access token before every AI request, limits requests per account, limits upload sizes, and times out provider calls. Local development defaults to loopback; hosts that provide `PORT` listen on `0.0.0.0`. The app attaches its current session token automatically. `/health` remains public and does not call a model. Browser requests require an exact `ALLOWED_ORIGINS` match; native apps do not send an Origin header.

### Hosted API for iOS and Android previews

Claro remains a cross-platform Expo app. Deploy only the Node API using `render.yaml` as a Render Blueprint. It uses the free plan and requires an `OPENAI_API_KEY` entered into Render's server environment. No `.env` file or Supabase admin key belongs in GitHub or the app bundle. `SUPABASE_URL` identifies the existing auth project; signature verification uses its public signing keys.

After deployment, verify the real HTTPS service URL's `/health` returns `ok: true` and the expected provider configuration. An unsigned request to an AI endpoint must return 401; verify a signed-in app can generate a recommendation and save/accept it. Set **EXPO_PUBLIC_API_URL** to that service's HTTPS base URL (without `/api`) in the Expo project's **preview** environment. Keep the existing public Supabase URL and anon key in that environment too. Use the **production** environment for the `beta` profile.

The EAS post-install check rejects missing, HTTP, localhost, and LAN API URLs for `preview` and `beta` builds. Rebuild after changing public environment variables: already installed builds retain their bundled URL. The native app connects directly to the hosted API, so the developer's laptop and Metro server can be off.

Render's free service sleeps after idle time, so the first request may be delayed or need retrying. Open `/health` before a class demonstration to let it start. An always-on paid plan is an optional hosting upgrade, not a requirement for the app. Native-only deployment sets `ALLOWED_ORIGINS` to an empty string; add an exact HTTPS web origin only if publishing a browser version later.

### API troubleshooting

- `GET /health` reports server availability, active provider/model, and whether a key is configured, without returning the key.
- A missing key produces a setup message and leaves the new-task details unsaved for retry. Existing task editing and manual priority controls remain available.
- 401/403 from the provider: check the selected provider's key and model permissions.
- 429: provider quota or rate limit; wait and retry. No substitute AI output is generated.
- A connection error on a phone: check its API URL, Wi-Fi, and your local firewall.
- A response rejected as incomplete: the API terminal reports a safe field path, category, and validation code, without business details or model output. The app identifies whether contacts, links, the daily plan, or other recommendation details failed validation. No automatic extra model call is made.
- Priority suggestions have a 30-second provider timeout and 35-second app timeout. Decision research has a 65-second limit, the combined server request is bounded at 100 seconds, and the app stops waiting after 120 seconds. Cancellation preserves the task details.

## Checks

```sh
npm run typecheck
npm test
npx expo install --check
npm run build
```

The existing tests cover priority allocation, zero-weight edge cases, date validation, saved-data round trips, priority snapshots, the two priority-suggestion request/response contracts, provider selection/failures, cancellation, development URL resolution, and HTTP endpoints. Their OpenAI and Groq calls are mocked. Live decision-response checks are described above; calendar acceptance has not been exercised in those checks. `npm run build` exports iOS, Android, and web JavaScript bundles; it is not a native device build.

Manual walkthrough, when model usage is authorized: **Tasks → Add task → details → Help me make a decision → Why? → adjust sliders → Continue to decision → review choice/contact/specifications/daily actions → Add plan to calendar → confirmation banner → Tasks → reopen the saved plan**. Also check clarification questions, cancellation, retry, a changed deadline, editing details before acceptance, and duplicate acceptance. Reopening an unchanged plan and accepting it should not repeat model requests. This new-flow walkthrough remains unrun.

## Code map

```text
src/app/(tabs)/       Home, Tasks, Priorities, Calendar
src/app/decision/     Save, edit, detail, and compare flows
src/app/task/         Add/edit task flow, priorities, researched decision page
src/components/      Shared interface and priority ring
src/components/NewTaskForm.tsx Decision details, AI review, and confirmed task creation
src/lib/model.ts     Types, exact allocation, validation
src/lib/store.tsx    Account-scoped Supabase store and refresh lifecycle
src/lib/account-data.ts Typed task/decision reads and atomic writes
src/lib/account-controller.ts Serialized reads/writes and account invalidation
src/lib/ai.ts        Client for the local AI proxy
src/lib/decision-ai.ts Decision-analysis request/response validation and cancellable requests
src/lib/decision-plan.ts Shared recommendation/schedule contract and validation
src/lib/decision-plan-client.ts Cancellable decision-plan request
src/lib/decision-plan-service.ts Supabase draft persistence and atomic acceptance
src/lib/decision-plans.ts Account-scoped plan hooks and cache invalidation
src/lib/priorities/  Pure merge/scoring, typed Supabase service, hooks
src/lib/supabase.ts  Environment-based typed client
src/lib/auth.tsx     Shared Supabase Auth session
supabase/migrations/ Priorities and account data schema, RLS, seed, atomic RPCs
supabase/setup.sql  Combined one-time SQL Editor setup
server/              Priority suggestions, OpenAI web research, structured decision plans
tests/               Domain and API tests
```

## Sources

- [Figma prototype](https://www.figma.com/proto/f59g6mQpxCmEcYrHtvwsiw/Claro-Mid-fi?node-id=151-537&starting-point-node-id=151%3A537)
- [GitHub Models retirement](https://github.blog/changelog/2026-07-01-github-models-is-being-fully-retired-on-july-30-2026/)
- [Groq free-plan rate limits](https://console.groq.com/docs/rate-limits)
- [Groq structured outputs](https://console.groq.com/docs/structured-outputs)
- [Supabase Edge Functions with a model provider](https://supabase.com/docs/guides/ai/examples/openai)

---

## Move to your group's development build

**Before shared or EAS builds, the teaching team must configure your group.**
The `com.example.cs147lfinalstarter` identifiers in `app.json` are placeholders
for local native builds. The teaching team will push a commit that replaces both `ios.bundleIdentifier` and
`android.package` with your group's unique identifiers and sets the Expo owner,
EAS project ID (`extra.eas.projectId`), slug, and URL scheme. Do not register the
placeholder identifiers for your group's app.

After that configuration, one build leader installs the development client:

```sh
npx expo install expo-dev-client
```

Commit both `package.json` and `package-lock.json`. Teammates pull those changes
and run `npm ci`. Build and install the matching development app as described
below, then start its server:

```sh
npm run start:dev
```

Scan the QR code to open your installed development app. 

## For build leaders: generate builds

After the teaching team configures your EAS project and you have installed
`expo-dev-client`, sign in with **your own invited Expo account**:

```sh
npx eas-cli@latest login
npx eas-cli@latest whoami
npx eas-cli@latest project:info
```

Confirm that the owner and project are your assigned group. Run only the command
for the platform and kind of build you need:

```sh
# Development app for a physical device; loads code from a development server.
npx eas-cli@latest build --profile development --platform ios
npx eas-cli@latest build --profile development --platform android

# Standalone preview; bundles the current code for independent testing.
npx eas-cli@latest build --profile preview --platform ios
npx eas-cli@latest build --profile preview --platform android
```

Share the resulting installation link. Physical iOS devices must be registered
in the class Apple Developer account's provisioning profile, which the teaching team will contact you about.

**One app identity:** The profiles use the same app identifiers. Installing a
preview replaces the development app on that device. Reinstall the development
app before returning to `npm run start:dev`.

### Development builds for simulators

An iPhone build cannot run in an iOS Simulator. For a simulator development app,
use the separate profile, then install the completed simulator build:

```sh
npx eas-cli@latest build --profile development-simulator --platform ios
npx eas-cli@latest build:run --platform ios
```

Select the simulator build when prompted, then use `npm run start:dev` and press
`i`. For Android, install the development APK on your emulator and press `a`.

Alternatively, with the native development tools installed and your group's
configuration ready, build and install locally:

```sh
npx expo run:ios
npx expo run:android
```

These commands compile native apps. They differ from `npm run ios` and
`npm run android`, which open Expo Go. Rebuild your development app after adding
native libraries or changing native configuration.

## Replace the placeholder branding

Change `expo.name` in `app.json`. Replace `assets/icon.png`,
`assets/adaptive-icon.png`, and `assets/splash-icon.png` with your own PNGs. The
included images are all 1024 x 1024; the app icon is opaque and the adaptive/splash
images have transparent backgrounds. Adjust the splash plugin's background color
and image width in `app.json` as needed.

Verify the installed icon and splash screen in a **preview build**. Rebuild after
changing these native assets.

## Checks and credentials

```sh
npm run typecheck
npx expo install --check
npx expo-doctor@latest
```

Keep passwords, signing files, and server-side keys out of the repository.

## Reference

- [Expo CLI launch targets](https://docs.expo.dev/more/expo-cli/)
- [Start developing and Expo Go sign-in](https://docs.expo.dev/get-started/start-developing/)
- [SDK 58 release notes and tunnels](https://expo.dev/changelog/sdk-58)
- [Expo Router setup](https://docs.expo.dev/router/installation/)
- [Development builds](https://docs.expo.dev/develop/development-builds/introduction/)
- [Build profiles](https://docs.expo.dev/build/eas-json/)
- [iOS Simulator builds](https://docs.expo.dev/build-reference/simulators/)
- [Internal distribution](https://docs.expo.dev/build/internal-distribution/)
- [Splash screen and app icon](https://docs.expo.dev/develop/user-interface/splash-screen-and-app-icon/)
- [Environment variables](https://docs.expo.dev/guides/environment-variables/)
