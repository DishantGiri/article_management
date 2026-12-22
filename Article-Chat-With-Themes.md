# Build private chat with customizable themes inside the article management system

You are the senior full-stack engineer and product designer working in my existing article management repository. Implement the complete chat feature in this project. Keep the article editor usable throughout. Support recorded voice messages and uploaded videos. Exclude voice calls, video calls, live meeting features and call buttons everywhere.

## 1. Start with the existing application

Inspect the project instructions, package manager, routes, layout, editor state and autosave, authentication, workspace boundaries, permission checks, database, file storage, notifications, design tokens and tests. Summarize where the changes belong, then implement them. Reuse the existing stack and conventions. If the project uses Next.js, TypeScript, Tailwind, shadcn/ui, Prisma and PostgreSQL, extend those components and services. Keep browser-only chat code out of server rendering. Preserve unrelated changes and existing article workflows.

Build in working increments, starting with two signed-in users exchanging an encrypted message. Then add groups, media, search, commands, notifications and personal appearance settings. If messaging already works, preserve it and focus on section 9. Use real persistence and real synchronization. Keep demo data in test fixtures only.

## 2. Make chat work alongside writing

- Add a Messages icon with an accessible unread count to the signed-in header. Clicking it opens a 400 px right panel with recent conversations, search, New chat and New group. Keep the article visible and editable. Dock the panel when the editor has space and use a dismissible overlay otherwise.
- Selecting a conversation replaces the list inside the narrow panel. Back returns to the same list position. Minimize to a small unread indicator. Expand to a full inbox and offer Return to article. Preserve the article editor instance, unsaved changes, selection, undo history, scroll position and autosave. Restore focus to the editor when chat closes.
- Share one chat session between compact and expanded views. Preserve unsent drafts, replies, uploads and scroll positions per conversation. Opening chat must never publish, submit or reload an article.
- In the full inbox, use a roughly 320 px conversation list, a fluid thread and an optional 320 px details pane. Collapse details into a drawer on medium widths. On phones use one full-screen pane at a time, safe-area padding, dynamic viewport height, Back navigation and a composer that stays above the keyboard.
- Opening a conversation lands at the first unread message or restores the last reading position. A notification or search result jumps to the target and briefly highlights it. Show a New messages button when the reader is scrolled up. Never pull them away from older messages.

## 3. Design the interface around Google Material Design 3

Use Google's adaptive list-detail pattern and Google Chat's shared-content view as references. Match the existing product's typography and brand colors. Reuse accessible components, with locally hosted Material Symbols Rounded where appropriate. Avoid importing a second UI framework for styling.

- Use a calm surface, subtle dividers, a single accent, 8 px spacing increments, 40 px avatars, 15–16 px message text and 44–48 px touch targets. Define light and dark theme tokens, visible keyboard focus and sufficient contrast.
- The inbox has All, Unread, Groups and Archived filters. Show pinned threads first, then recent activity. Each row has an avatar, name, time, one-line local preview, unread count and muted or draft indicator. Use a soft tinted background for the selected conversation.
- Keep the thread header and composer fixed within the panel. Put the avatar, name, optional status, search, appearance gear and overflow menu in the header. Selecting the name opens details. Only the message timeline scrolls within the thread.
- Align incoming bubbles left on a neutral surface and outgoing bubbles right on a tinted primary surface. Default to 20 px outer radii, smaller adjoining corners for consecutive messages, 12 px horizontal padding and a maximum width of 72% on desktop or 86% on phones. Wrap long URLs and preserve line breaks. Group messages by sender and time. Show sender names and avatars in groups, date separators, an unread divider, discreet timestamps and accessible status labels.
- Use a compact reaction strip and actions menu on hover, keyboard focus or long press. Include Reply, React, Copy, Edit own, Pin, Save privately, Select and permitted deletion options. Tapping a reply jumps to the original. Handle unavailable originals gracefully.
- Use subtle 160–220 ms transitions for the drawer, menus, reactions and new bubbles. Respect reduced motion. Include loading, empty, offline, reconnecting, failed upload, blocked microphone and unavailable key states. Support keyboard-only use, screen readers and Escape to dismiss the topmost menu or panel.

## 4. Build the composer and article actions

Provide an expanding multiline composer with Attach, emoji, GIF, microphone and Send. Enter sends, Shift+Enter adds a line. Respect IME composition. Scope shortcuts to the chat composer so typing in the article editor never triggers them. Support paste, drag and drop, attachment previews, captions, progress, cancellation and retry.

Typing / at the start opens a searchable command menu with icons, descriptions, arrow navigation, Enter and Escape. Show only commands available to the current user. Never send the command text by accident.

| Command | Behavior |
| --- | --- |
| /article | Pick an accessible article and preview a secure reference before sending. |
| /review | Pick an article, eligible reviewer and optional note. Confirm before creating a review request through the existing workflow. If none exists, send a clearly labeled chat request only. |
| /gif, /emoji | Open the relevant picker. |
| /voice, /attach | Open the recorder or file picker. |
| /search, /media | Search this thread or open its shared content. |
| /pin, /mute, /help | Choose a message to pin, choose a mute duration or show available commands. |

Add Share in chat to the article editor. Open a recipient picker and a removable reference chip. Sending is explicit. Sharing never grants article permissions. Resolve article titles, thumbnails and workflow status for each viewer through the existing authorized API. Recheck access on open and after permission changes. Show “Article unavailable” without revealing restricted details. Never include an unpublished body, secret preview token or private URL in a link preview or push notification.

## 5. Support media and voice notes

- Support images, GIFs, uploaded videos, recorded voice notes, approved documents, safe clickable links, Unicode emoji, reactions and group @mentions. Provide an image viewer, inline video controls and user-initiated playback.
- Ask for microphone access only after a recording gesture. Show a live waveform, timer, pause, resume, discard, preview and explicit Send. Release the microphone on stop, cancel, navigation or session loss. Detect supported recording formats and offer audio upload when recording is unavailable. Show duration, seeking and 1×, 1.5× and 2× playback.
- Use a local GIF collection or a privacy-reviewed opt-in search provider. Never pass conversation text to a GIF service. Send encrypted media instead of tracking URLs. Disable automatic third-party previews and external image loads by default.
- In conversation details, show searchable Media, Links, Files, Voice and Pinned tabs. Group by month, lazy-load thumbnails and support Jump to message. Keep these views consistent with edits, deletions and access changes.

## 6. Make messaging reliable

- Support private one-to-one chats and invite-only groups. Reuse an existing direct thread for the same pair in a workspace, including concurrent creation. Restrict people search to eligible users. Support group creation, rename, description, crop/change/remove group image, member list, invite, remove, leave, ownership transfer and owner/admin/member permissions. Protect the last owner.
- Show live typing with expiry, optional presence, unread counts, mentions, pin, archive, mute and per-chat notification settings. Use stable client transaction IDs, authoritative ordering, deduplication, reconnect catch-up and cursor pagination. Keep scroll position stable when loading history. Virtualize long timelines and lazy-load heavy pickers and players.
- Show Sending while pending, Sent after durable service acknowledgement, Delivered only after a recipient device acknowledges receipt, Seen only after the relevant message is actually visible in the focused conversation, and Failed with Retry. Implement a recipient acknowledgement if the transport lacks one. Never infer delivery from online presence. Respect receipt settings and show group receipt details per person.
- Provide in-app notifications across the dashboard, optional sound, mentions-only mode and opt-in browser push. Default lock-screen text to “New message”. Suppress duplicate alerts across tabs and alerts for messages already visible in the active thread. On click, recheck membership and open the correct conversation.

## 7. Define deletion and search precisely

| Action | Required result |
| --- | --- |
| Delete for me | Hide selected messages for my account across my devices. Everyone else retains their copy. |
| Unsend for everyone | Allow the author to retract their own sent messages. Enforce permission on the service. Replace content with “Message unsent” for participants, including after reconnect. |
| Clear chat for me | Hide my history through a confirmed message boundary. Keep the conversation and future messages. |
| Delete chat for me | Clear my history and remove the inbox entry. A new message can reopen it without restoring cleared history. Keep leaving a group separate. |

Support multi-select with a count, Cancel and confirmation showing the action and scope. If ownership is mixed, allow Delete for me and explain why bulk unsend is unavailable. Report partial failures. Remove affected previews, quoted excerpts, attachment references, thumbnails, pins, notifications where supported and search entries. Prevent stale sync from restoring content. Explain that retraction cannot erase screenshots, downloads or copies already made.

Search the current conversation or all accessible chats on the device. Filter by sender, date, message type and attachments. Highlight matches, show the result count, support next/previous and jump to the exact message. Indicate when only part of history is indexed.

## 8. Enforce privacy and access

- Require end-to-end encryption for direct and group message bodies, edits, quoted content, article references, files, voice notes, videos and thumbnails. Use a maintained messaging SDK and its documented attachment encryption. Never invent a protocol or fall back to plaintext. If no suitable service exists, evaluate a private, non-federated Matrix deployment with matrix-js-sdk and its supported Rust crypto integration. Document infrastructure, identity mapping and deployment requirements. Keep one authoritative messaging transport.
- Bind each device to the authenticated account and workspace. Provide device verification, new-device warnings, revocation and encrypted recovery with a user-controlled recovery secret. Coordinate tabs to avoid concurrent writers to the same crypto store. Show a truthful locked state when keys are unavailable. Never show a verified badge before verification succeeds.
- Enforce membership and role checks for every read, send, subscription, mutation and media access. Revoke access on removal or account suspension and use the SDK's group key rotation. Removed members must lose access to future content. Default new members to history from joining. Verify the chosen service enforces that policy.
- Keep plaintext and private keys out of application databases, logs, analytics, crash reports and push payloads. Use local search with an encrypted persistent index or a memory-only index. Isolate accounts and clear local sensitive data on sign-out. Document visible metadata, including any exposed group names, avatars, participants, timestamps and receipts. Use encrypted group metadata when confidentiality is required.
- Require HTTPS and secure real-time transport. For WebSockets, validate allowed origins, authenticate connections, expire sessions and authorize each action. Validate event schemas, rate-limit sends and uploads, enforce size limits, render untrusted text safely and restrict link schemes. Use private storage and authenticated downloads. Validate supported file types before encryption and after decryption. Do not claim server-side inspection of opaque ciphertext.
- Document the limits of browser security, endpoint compromise, retention and deletion. Never promise absolute security.

## 9. Personalize chat appearance for each user

Work in the existing chat implementation. Preserve chat security, real-time delivery, article permissions and unsaved editor state. Implement the UI, data model, authenticated persistence and tests. If the core chat is already built, limit changes to appearance and integration points. Do not introduce call buttons.

### Open settings from the conversation

- Add a visible settings gear with a 44 px minimum target, the tooltip “Chat appearance” and an accessible name in both the compact and expanded chat header. Keep the usual search and conversation details actions.
- On a wide screen, open a 360–420 px settings panel beside the thread, replacing any open details panel. In the compact editor chat, keep the current panel width and show a small live preview above the controls. On a phone, use a bottom sheet with a sticky preview and sticky Cancel and Save changes buttons. Keep the controls scrollable and reachable at 320 px width, 200% zoom and with the software keyboard open.
- Keep the actual conversation mounted. Preserve draft text, pending uploads, recording state and reading position when possible. Never mark hidden messages Seen. If the chat is locked, use fictional sample bubbles for the preview.
- Match the project's Material Design 3 styling. When the starter kit is available, use its Chat-Appearance.html as a behavior and visual reference. Reuse the existing components and focus management. Do not embed the demo in production.

### Make each choice personal

Open with the heading “Chat appearance” and the helper “Only you can see these changes.” Provide a segmented All chats / This chat switch, including in groups. A user can have one workspace default and an optional full override for each conversation. An override only changes that user's view. It never changes other members’ themes, sends an event to the group, or creates a message.

Resolve the saved style in this order, from highest to lowest priority.

1. This user's override for this conversation and workspace.
2. This user's default for the active workspace.
3. The application default.

Preview changes instantly in memory. Save changes commits the selected scope. Cancel restores the saved appearance. Confirm before discarding changes on close, Escape, scope switch or navigation. Reset stages the original application theme for All chats. Use default removes only the active override on Save. Show when a chat has an override while editing All chats. Reapply the override when the user leaves that preview.

### Give the user precise controls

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

### Wire up real persistence and privacy

- Reuse the current authenticated settings API or implement a validated read, save and reset flow. Use distinct unique keys for workspace defaults and conversation overrides. Avoid ambiguous nullable uniqueness. Derive user identity from the session. Check workspace access and current membership on the server before reading or writing any override.
- Store only a schema version, allowed appearance values and an update revision with the relevant identifiers. Use the existing preference sync mechanism to update the user's own sessions. Exclude chat content, participant lists, private keys and article data. Handle conflicts and failed saves explicitly. Keep the pending selection available for retry.
- Use stable palette, font and wallpaper IDs. Validate all IDs, colors and number ranges on the server. Reject arbitrary HTML, CSS, SVG markup, remote URLs and executable input. Load bundled artwork and local fonts. If the project prohibits data URLs, serve the bundled SVGs as same-origin assets and use a reviewed rendering strategy for dynamic color changes.
- Load the correct theme before showing the thread to avoid a flash. Clear account-specific caches on logout or account switch. Never use a shared local-storage key for production preferences.
- If the supplied source kit is available, adapt theme.mjs and chat.css. Cache the artwork by wallpaper, resolved mode, palette and background. Updating a font or slider must not regenerate or download the SVG on every frame. Keep the chat editor responsive on low-end devices.

### Verify before completion

1. Use two accounts in the same group. Save a personalized theme for one member and verify the other member’s view stays unchanged.
2. Apply a default, override one chat, change the default again, then remove the override. Verify inheritance after refresh and on a second signed-in device.
3. Test custom hex values, very light and very dark colors, every preset, System mode changes, all SVGs, Plain and 0% intensity. Confirm readable text and controls.
4. Test unsaved changes, Escape, Cancel, keyboard navigation, failed persistence, unauthorized access, account switching and font fallback.
5. Check desktop, a 400 px docked panel and a 320 px phone. Verify no horizontal overflow, clipped controls, lost article drafts, duplicated listeners or unexpected read receipts.
6. Run lint, type checks, tests and a production build. Summarize changed files, migrations, setup, verified results and remaining limitations.

## 10. Prove the implementation works

Run the project's lint, type checks, tests and production build. Add integration and browser tests with two users, an unauthorized third account, multiple tabs and an offline device.

1. Type an unsaved article, open chat, send a voice note, expand, minimize and return. Verify the original text, selection, undo and autosave survive.
2. Test mobile keyboard behavior, dark mode, keyboard navigation, denied microphone permission, media retry and a large conversation. Verify no call controls exist.
3. Verify a background tab cannot mark messages Seen. Disconnect during send and confirm one message appears after retry. Test group receipts and duplicate notification suppression.
4. Test cross-workspace denial, removed members, revoked devices, restricted articles and encrypted media. Confirm server data, logs and notifications contain no plaintext message bodies.
5. Test individual and bulk deletion, offline unsend, clearing history and a later incoming message. Confirm deleted items disappear from search and shared content and do not return on resync.

Deliver working code, migrations, example environment variables without secrets, local setup, deployment and rollback instructions, test results and any remaining limitations. Clearly identify any external service needed before launch. Do not mark an untested feature complete.

## Implementation references

- [Google Material Design 3 adaptive layouts](https://developer.android.com/develop/adaptive-apps/guides/list-detail)
- [Google Chat shared files, links and media](https://support.google.com/chat/answer/7651457?hl=en)
- [Material Symbols](https://developers.google.com/fonts/docs/material_symbols)
- [OWASP WebSocket Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html)
- [Matrix JavaScript SDK](https://matrix-org.github.io/matrix-js-sdk/)
- [Matrix client-server specification](https://spec.matrix.org/latest/client-server-api/)
