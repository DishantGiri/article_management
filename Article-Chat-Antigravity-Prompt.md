# Build private chat inside the article management system

You are the senior full-stack engineer and product designer working in my existing article management repository. Implement the complete chat feature in this project. Keep the article editor usable throughout. Support recorded voice messages and uploaded videos. Exclude voice calls, video calls, live meeting features and call buttons everywhere.

## 1. Start with the existing application

Inspect the project instructions, package manager, routes, layout, editor state and autosave, authentication, workspace boundaries, permission checks, database, file storage, notifications, design tokens and tests. Summarize where the changes belong, then implement them. Reuse the existing stack and conventions. If the project uses Next.js, TypeScript, Tailwind, shadcn/ui, Prisma and PostgreSQL, extend those components and services. Keep browser-only chat code out of server rendering. Preserve unrelated changes and existing article workflows.

Build in working increments, starting with two signed-in users exchanging an encrypted message. Then add groups, media, search, commands and notifications. Use real persistence and real synchronization. Keep demo data in test fixtures only.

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
- Keep the thread header and composer fixed within the panel. Put the avatar, name, optional status, search and overflow menu in the header. Selecting the name opens details. Only the message timeline scrolls within the thread.
- Align incoming bubbles left on a neutral surface and outgoing bubbles right on a tinted primary surface. Use 18 px outer radii, smaller adjoining corners for consecutive messages, 12 px horizontal padding and a maximum width of 72% on desktop or 86% on phones. Wrap long URLs and preserve line breaks. Group messages by sender and time. Show sender names and avatars in groups, date separators, an unread divider, discreet timestamps and accessible status labels.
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

## 9. Prove the implementation works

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
