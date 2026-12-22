# Integrate personal chat themes into the article management system

Work in the existing chat implementation. Preserve chat security, real-time delivery, article permissions and unsaved editor state. Implement the UI, data model, authenticated persistence and tests. If the core chat is already built, limit changes to appearance and integration points. Do not introduce call buttons.

## Open settings from the conversation

- Add a visible settings gear with a 44 px minimum target, the tooltip “Chat appearance” and an accessible name in both the compact and expanded chat header. Keep the usual search and conversation details actions.
- On a wide screen, open a 360–420 px settings panel beside the thread, replacing any open details panel. In the compact editor chat, keep the current panel width and show a small live preview above the controls. On a phone, use a bottom sheet with a sticky preview and sticky Cancel and Save changes buttons. Keep the controls scrollable and reachable at 320 px width, 200% zoom and with the software keyboard open.
- Keep the actual conversation mounted. Preserve draft text, pending uploads, recording state and reading position when possible. Never mark hidden messages Seen. If the chat is locked, use fictional sample bubbles for the preview.
- Match the project's Material Design 3 styling. Use the included Chat-Appearance.html as a behavior and visual reference. Reuse the existing components and focus management. Do not embed the demo in production.

## Make each choice personal

Open with the heading “Chat appearance” and the helper “Only you can see these changes.” Provide a segmented All chats / This chat switch, including in groups. A user can have one workspace default and an optional full override for each conversation. An override only changes that user's view. It never changes other members’ themes, sends an event to the group, or creates a message.

Resolve the saved style in this order, from highest to lowest priority.

1. This user's override for this conversation and workspace.
2. This user's default for the active workspace.
3. The application default.

Preview changes instantly in memory. Save changes commits the selected scope. Cancel restores the saved appearance. Confirm before discarding changes on close, Escape, scope switch or navigation. Reset stages the original application theme for All chats. Use default removes only the active override on Save. Show when a chat has an override while editing All chats. Reapply the override when the user leaves that preview.

## Give the user precise controls

| Setting | Required behavior |
| --- | --- |
| Mode | Light, Dark and System. Follow OS changes while System is selected. Keep light and dark custom colors separate. |
| Color theme | Six named swatches with a checkmark, selected outline and keyboard support. Include Iris, Lagoon, Pine, Rose, Amber and Slate. |
| Custom colors | Pair a native picker and validated #RRGGBB input for background, outgoing bubble, incoming bubble and accent. Keep incomplete hex edits local until valid. |
| SVG wallpaper | Show actual thumbnails for Peaks, Waves, Bloom, Orbit and Plain. Recolor the artwork using the palette and background. Peaks uses daylight or a crescent moon. Plain shows only the exact chosen background. |
| Wallpaper intensity | 0–100% with numeric feedback. Fade only the decorative layer, leaving bubbles and controls opaque. Disable or hide for Plain. |
| Font | Offer locally hosted DM Sans, Nunito, Lora, DM Mono and System. Show each typeface by name. Support font fallback for Nepali, other scripts and emoji. |
| Text size | 13–24 px in 1 px steps with a live value. Use comfortable line spacing and keep mobile inputs at least 16 px. |
| Bubble shape | Radius slider from 4 to 26 px. Preserve direction and grouped corners in direct and group chats. |

Apply the resolved palette to composer actions, selections, links, quotes, reactions, file cards, voice controls, unread badges and focus rings. Keep functional icons and timestamps legible. Calculate contrast after blending. Target 4.5 to 1 for normal text and 3 to 1 for meaningful controls. Auto-select readable foregrounds, use an outline when a button blends into the surface and provide text or icons alongside color cues. Do not lower the opacity of status text to achieve a muted look if readability suffers.

Keep chat typography and wallpaper scoped to the chat container. Never restyle article content, the editor, navigation or unrelated pages. Respect reduced motion. Use a short color transition and a static SVG layer with pointer events disabled. Preserve the reader's anchor on size changes and invalidate affected virtualized row measurements.

## Wire up real persistence and privacy

- Reuse the current authenticated settings API or implement a validated read, save and reset flow. Use distinct unique keys for workspace defaults and conversation overrides. Avoid ambiguous nullable uniqueness. Derive user identity from the session. Check workspace access and current membership on the server before reading or writing any override.
- Store only a schema version, allowed appearance values and an update revision with the relevant identifiers. Use the existing preference sync mechanism to update the user's own sessions. Exclude chat content, participant lists, private keys and article data. Handle conflicts and failed saves explicitly. Keep the pending selection available for retry.
- Use stable palette, font and wallpaper IDs. Validate all IDs, colors and number ranges on the server. Reject arbitrary HTML, CSS, SVG markup, remote URLs and executable input. Load bundled artwork and local fonts. If the project prohibits data URLs, serve the bundled SVGs as same-origin assets and use a reviewed rendering strategy for dynamic color changes.
- Load the correct theme before showing the thread to avoid a flash. Clear account-specific caches on logout or account switch. Never use a shared local-storage key for production preferences.
- If the supplied source kit is available, adapt theme.mjs and chat.css. Cache the artwork by wallpaper, resolved mode, palette and background. Updating a font or slider must not regenerate or download the SVG on every frame. Keep the chat editor responsive on low-end devices.

## Verify before completion

1. Use two accounts in the same group. Save a personalized theme for one member and verify the other member’s view stays unchanged.
2. Apply a default, override one chat, change the default again, then remove the override. Verify inheritance after refresh and on a second signed-in device.
3. Test custom hex values, very light and very dark colors, every preset, System mode changes, all SVGs, Plain and 0% intensity. Confirm readable text and controls.
4. Test unsaved changes, Escape, Cancel, keyboard navigation, failed persistence, unauthorized access, account switching and font fallback.
5. Check desktop, a 400 px docked panel and a 320 px phone. Verify no horizontal overflow, clipped controls, lost article drafts, duplicated listeners or unexpected read receipts.
6. Run lint, type checks, tests and a production build. Summarize changed files, migrations, setup, verified results and remaining limitations.
