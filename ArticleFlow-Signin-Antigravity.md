# ArticleFlow • Pre-login redesign

Act as the lead product designer and frontend engineer on the existing ArticleFlow Next.js application. Implement the redesign in the repository and verify it locally. Deliver working code, a responsive layout and tested interactions. Keep changes scoped to the public sign-in experience. Do not deploy or change production settings.

## 1. Read the project first

- Target route - https://dailyworkreport.com/auth/signin?callbackUrl=%2F
- Motion and composition reference - https://dribbble.com/shots/26592174-Landing-Page-Animation-for-AI-Video-Production-Platform
- Use the two supplied AMS screenshots for dashboard and product-catalog layout, the supplied ArticleFlow branding kit for artwork, and the existing application for actual behavior.
- Locate the route, its layout and loading state, the existing Google sign-in handler, error mapping, callback handling, session redirect, theme provider and shared brand component. Check the installed Next.js version, router, styling conventions, available motion libraries and package manager. Follow them.
- Preserve existing provider configuration, authorization checks, domain restrictions, approved redirects, session logic, middleware, roles, API routes, and all authenticated pages. Keep the current pathname and query string intact. Keep valid return destinations working, including deep links. Never pass untrusted callback values directly into a new redirect.
- If an asset is missing, report the missing path and continue other work. Never replace the ArticleFlow logo with generated lettering, a generic icon or the previous feather badge.

## 2. Creative direction

Design a memorable front door for a team that researches products, writes articles, checks affiliate links and reviews output across multiple sites. Returning staff should be able to start Google sign-in in one click. Curious visitors can scroll through a short, optional demonstration.

Adapt the reference's sequence of a slim header, centered two-weight headline, closely grouped actions, a hero device rising from a dark backdrop, tight interface close-ups and a quieter final invitation. Create original ArticleFlow visuals throughout. Replace the handheld device with a single open graphite laptop in every viewport. Exclude phones, hands, video-camera controls, video-production claims and stock footage. Never embed the reference video or hotlink its artwork.

Give the page one recognizable motion detail. An emerald line begins like the stroke of the ArticleFlow quill, becomes the productivity curve on the laptop display, then reappears as the active indicator for the workflow preview. Keep it subtle enough that a returning user can ignore it.

## 3. First viewport

Use a centered composition with generous upper space and one large laptop beneath the copy. Remove the old split login panel and repeated feature list from this route. Avoid a large authentication card, a preliminary splash, full-page loader, generic floating badges, particle fields, oversized glass panels or multiple competing calls to action.

### Header

- Use a content width near 1240px and a header height of 68–76px on desktop. Give the edges responsive padding. Align the animated ArticleFlow logo on the left, optional “Workflow” and “Features” anchor links in the middle and the existing theme control on the right.
- The full logo should measure about 164–184px wide on desktop and 132–148px on small screens. Keep the original aspect ratio. Do not add a second brand label.
- Once the main Google button leaves the viewport, show a compact “Sign in with Google” action in the sticky header if space permits. Use the same handler and pending state. Reserve its space to avoid a jump. When space is limited, show a compact “Sign in” anchor that returns focus to the primary button. Ensure hidden duplicates cannot receive focus.
- At the top use a transparent header. After scrolling add a mostly opaque theme-colored surface and a fine divider. Keep the header from obscuring anchor destinations.

### Exact hero copy

Use one H1 with a deliberate two-line break on wide screens.

Line 1 - “From product research”
Line 2 - “to published articles.”

Set the first line in a lighter near-white weight and the second in bold emerald. In light mode use charcoal and deep green. The text must stay legible without effects. Use the existing sans-serif font where possible, approximately clamp(36px, 5.1vw, 80px), 1.04 line height and tight optical tracking. Let the lines wrap naturally on small screens.

Supporting sentence - “Research products, assign drafts, check affiliate links and track publishing across your sites.”

Primary action - “Sign in with Google”. Reuse the existing working button and proper multicolor Google mark on a high-contrast neutral surface. Keep its height about 50px. Show the signed-out action as soon as the current auth flow allows. It must be usable while the reveal runs.

Secondary action - “Explore the workflow” with a small down arrow. Use a quiet outlined or text treatment. Scroll to the laptop controls and move focus appropriately. Preserve the current query string. Never route to a protected page for the tour.

Account hint - “Use your @fishtailinfosolutions.com Google account.” Confirm the current domain against existing project configuration and use that source of truth. Show this hint immediately below the controls. Do not make it a banner.

At 1366×768, aim for the headline to start around y=110, actions near y=330 and the laptop lid to start around y=435. Adjust to actual font metrics. Show the upper dashboard and charts before the fold. The base can appear as the user scrolls. At 1536×864 and 1920×1080 reveal more of the laptop. On short screens prioritize the logo, title, Google action and account hint. Do not force the whole page into a fixed height.

## 4. Color, type and brand

Respect the user's saved light, dark or system preference. Use the installed theme provider and prevent a mismatched first paint. Scope all new design tokens to the public page.

| Role | Dark | Light |
| --- | --- | --- |
| Page | #050B0E | #F7FAF9 |
| Secondary surface | #121A20 | #FFFFFF |
| Primary text | #F4F7F8 | #14181F |
| Secondary text | #AFBDC3 | #50616A |
| Highlight text | #37D5A0 | #007A58 |
| Chart stroke | #15BE89 | #059669 |
| Chart contrast | #F5A51B | #D97706 |

Use a wide, low-opacity petrol-green glow behind the laptop and a soft contact shadow under its base. Keep the upper background calm. For light mode use a pale mint wash and soft gray edge lighting. Use amber only for chart contrast and pending status. Preserve the existing compact blue and violet metric icons within the AMS preview.

Reuse ArticleFlowLogo.tsx and ArticleFlowLogo.module.css if installed. Locate these assets in public/articleflow or the extracted brand kit.

- ArticleFlow-Animated-Light.svg for the light background
- ArticleFlow-Animated-Dark.svg for the dark background
- ArticleFlow-Mark-Light.svg and ArticleFlow-Mark-Dark.svg for compact placements

Keep the SVGs external so internal animation and reduced-motion rules survive. Preserve the favicon. Use one full animated mark in the header. Use a quiet compact mark inside the sample workspace and avoid duplicated animation loops. Never invert the assets with filters.

## 5. Build the hero laptop

Make it a real visual focal point. Build an original, unbranded 16:10 laptop using layered CSS and SVG. The display has a thin metallic rim, inset near-black bezel, restrained top camera dot, hinge, thin keyboard-deck edge, center lip and a soft grounding shadow. Make the base slightly wider than the display. Use a front-facing view with mild perspective and precise alignment. Keep the screen crisp and undistorted at rest. Avoid a generic browser window, huge bezel, floating tablet or decorative traffic-light dots.

Size the entire laptop around min(86vw, 1080px) on desktop. Establish the display ratio and reserve the base height before load. Clip the UI only within the inner bezel. Keep the screen and chassis together during all transforms. Give the laptop a fully rendered initial state even when motion is disabled.

Recreate a simplified read-only dashboard within the laptop using lightweight HTML, CSS and inline SVG. Use the uploaded dashboard as a composition reference. Show a compact toolbar, “Workspace overview”, a small “Sample data” label, four metric tiles, the emerald production curve on the left, and the green/amber pipeline ring on the right. Use rounded 12–16px panels, subtle 1px borders, small outline icons and tabular numbers. Make the chart shapes clear from a distance. The preview should resemble the user's real product at a glance.

Use fictional local fixtures for the public demo. For example, use 128 products, 48 articles, 92 affiliate links and 2h 15m average writing time. The pipeline can start with 36 completed and 12 in review. If one review is approved, change the split to 37 and 11 and keep the total at 48. Show that transition once inside the demo.

Never copy the uploaded screenshots directly into the public site. Exclude real staff names, avatars, company performance numbers, partner names, links, audit records and private product details. Never import protected dashboard containers, run dashboard queries, contact private APIs, open sockets, pull in user sessions for the demo or embed the actual dashboard in an iframe. Use the existing sign-in session checks normally. Keep demo fixtures out of production data code.

## 6. Make the laptop tell a short story

Under the laptop, build a compact accessible set of tabs labeled “Overview”, “Products”, “Articles” and “Links”. Use one shared laptop and change its screen in place. Keep one short caption under the controls. The first scene is the dashboard overview. Visitors can explore the other scenes in any order. Do not auto-cycle while someone is reading.

### Overview - See what moved this month

Show the overview metrics, monthly line chart and pipeline ring. Draw the production line left to right, reveal the final point, then settle. Keep axes and data comprehensible. Add a small text legend so color is never the only indicator.

### Products - Find the next product to cover

Base this screen on the second supplied screenshot. Show “All products” and “Types & categories”, a compact summary row, search, status and site filter chips, then a short table. Include product name, availability, category and trend. Use fictional examples such as “Cedar Desk Lamp”, “Orbit Travel Mug” and “Northline Daypack”. Briefly emphasize the Cedar Desk Lamp row and reveal a “High interest” badge. Use the same example for the next two screens.

### Articles - Move a draft through review

Show “Cedar Desk Lamp review”, a short brief, a writing timer, draft and revision labels, and one reviewer note reading “Add the dimensions to the comparison.” Animate a single status change from “In review” to “Approved”. Keep the message and status readable after the animation ends.

### Links - Check each destination

Show the same article alongside region labels, a short list of example destinations, affiliate status and a link check. Use reserved example domains and no clickable external URLs. Reveal a final “3 destinations checked” confirmation. Never perform a real link check.

Keep preview-only controls decorative and out of the tab order. Make actual tour controls real buttons with keyboard support, visible focus and touch targets of at least 44px. Follow the accessible tabs pattern with matching labels and panels, arrow keys, Home and End. Give each tab a useful text alternative outside the decorative screen.

## 7. Feature section and closing

Below the laptop, use the section heading “One article, four handoffs.” Show four editorial feature tiles with tightly cropped UI details. Follow the reference's image-led rhythm, with a short title and a single sentence below each visual. Use a subtle vertical offset on alternating tiles at wide widths. Use two columns on tablet and a single column on narrow screens. Keep captions aligned and readable.

1. **Product research** - “Compare product categories, site availability and trends.” Show the product row and availability dots.
2. **Writing timers** - “Track the time spent on drafts and revisions.” Show a timer and a revision marker.
3. **Editorial review** - “Keep reviewer feedback beside the draft.” Show an inline note becoming resolved.
4. **Affiliate links** - “Check where each regional link sends readers.” Show the three regional checks.

Use detail crops of the same demo components instead of more device mockups. Stagger the panels once on entry. Do not make a tile look interactive unless it performs a real action. Avoid repeating the dashboard metrics elsewhere.

Close with “Ready to get back to work?” and the same Google action, account hint and shared error state. Use a compact footer containing the existing company or ArticleFlow copyright. Include only destinations already supported by the product. Omit public registration, pricing, fake reviews, invented usage statistics, download buttons, waitlists and unrelated marketing sections.

## 8. Animation choreography

Use CSS transitions, SVG strokes and IntersectionObserver, or the motion library already in the project. Prefer one animation system. Use natural scrolling and keep the entire experience optional.

- At first paint render the header, headline, actions and sign-in hint. Avoid a blank screen or blocking intro.
- During the first 450ms, reveal the headline with a restrained 10–14px rise and a 70ms stagger between lines. Keep the Google action visible and clickable.
- Between 150 and 950ms, bring the visible laptop from approximately translateY(32px), rotateX(7deg), scale(.965) to its resting position. Use a hinge-area transform origin. The screen should already contain readable data.
- From 650 to 1550ms draw the emerald chart stroke with SVG dash offset and sweep the ring into place. Then hold the completed view.
- As the user scrolls toward the workflow, gently bring the display closer by up to 4 percent and straighten its perspective. Keep controls and screen edges visible. Do not capture wheel events, pin users into a long animation, or lock body scrolling.
- On tab changes, crossfade screen layers over 220–300ms with at most 8px of motion. Keep the bezel still. Cancel obsolete transitions if tabs change rapidly. Reveal one meaningful detail per selected scene.
- Use 350–450ms feature entrances staggered by about 70ms. Keep hover motion under 3px. No infinite laptop bobbing, continuous counters, simulated cursor, typewriter headlines or autoplay video.
- With prefers-reduced-motion enabled, render the final composition immediately and switch tabs without animated transitions. Preserve focus, legibility and interaction. Stop decorative work when the section is offscreen or the document is hidden.

## 9. Sign-in behavior

All Google actions must use the existing sign-in implementation. Keep the project's existing Google provider, corporate account restriction and server-side enforcement. Preserve the original callback URL safely, plus existing unauthorized, canceled, failed and already-signed-in behavior. Never create a second authentication flow, hardcode a dashboard redirect or add password fields, sign-up, trial or demo accounts.

Use one shared pending state. Prevent double submission. While pending, keep button dimensions stable and show “Connecting to Google…” with a small spinner. Re-enable the controls after a recoverable failure. Present actionable errors near the initiating button and announce them accessibly. If the user returns with an authentication error, show it near the top sign-in action immediately. Never print raw provider errors, tokens or callback contents. Reuse existing error handling and approved messages where available.

Avoid unnecessary loading screens. If the existing route must wait for session resolution, keep its guard in place and use a compact, dimensionally stable loading treatment. No intentional delays for the animation.

## 10. Responsive implementation

- Wide desktop - keep headline and laptop centered. Cap widths and preserve whitespace on ultrawide monitors.
- Laptop - prioritize 1366×768 and 1536×864. Confirm the Google button, account hint and upper laptop content are visible at initial load.
- Tablet - reduce spacing, preserve the wide laptop, and use a two-column feature layout.
- Phone-sized screens - keep the same landscape laptop. Hide secondary navigation if needed, stack actions, and simplify its display to two metrics and one clear chart. Use two or three columns in sample tables, place detailed text below the device and use a two-by-two tab control if needed. Never substitute a phone illustration. Avoid sideways page scrolling.
- At 320px wide or 200% zoom, preserve all essential controls, account information, visible focus and readable text. Let the page grow vertically. Keep desktop and mobile content in the same accessible reading order.

## 11. Engineering and acceptance

Reuse existing components. A reasonable split is SignInPage, SignInActions, LaptopPreview, WorkflowTabs, PreviewScenes, FeatureDetails and a typed local fixture file. Adapt to the project's structure. Keep the surrounding shell server-rendered where supported, isolating interactive behavior in small components. Scope styles to this page. Avoid new heavy charting, animation or 3D dependencies. Use optimized local assets and reserved dimensions. Avoid per-frame React state updates, duplicated providers, hydration flashes and cumulative layout shifts.

Verify with the project's existing tooling. Run the available type checks, lint, relevant tests and production build. Check the signed-out page with the original encoded callback URL and a valid internal deep link. Use existing tests or mocked provider responses for success, restricted account, cancellation and retry. Do not sign into a real employee account or change live data.

Capture light and dark desktop screenshots at 1366×768 and 1536×864, plus one narrow view around 390×844. Also inspect 320px, 768px, 1024px and 1920px layouts. Test keyboard navigation, repeated tab changes, theme persistence, reduced motion, and a slow page load. Check that no protected dashboard requests fire before sign-in and that preview content contains only synthetic data.

Finish with a concise summary of changed files, screenshots or a short local recording if possible, tests actually run, and any remaining limitations. State whether the OAuth redirect was verified with mocks or a real approved test environment. Do not claim untested outcomes.
