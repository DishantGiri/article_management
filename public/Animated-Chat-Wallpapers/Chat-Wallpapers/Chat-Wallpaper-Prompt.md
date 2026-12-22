# Add animated SVG wallpapers and private custom photos to chat

Implement this feature in the existing article management system. Extend Settings → Chat appearance → Wallpaper. Inspect the repository first, then make the changes and run tests. Keep the existing editor, chat behavior, encryption, themes, colors, fonts, bubble shapes, settings scopes and saved preferences working.

## Add 12 choices

Retain Peaks, Waves, Bloom, Orbit and Plain. Add the following choices using the supplied manifest.json, animated/ and still/ files. If the pack is absent, create matching original SVG pairs. Do not use external illustration URLs.

| Theme | Motion |
| --- | --- |
| Phewa at Dawn | Painted boats bob and sunlight shimmers on the lake |
| Aurora Pines | Two translucent curtains of light drift above pine trees |
| Sakura Letters | Cherry petals move gently between flowering branches |
| Mustang Balloons | Striped balloons float at different heights above a copper valley |
| Lotus Pond | Koi move between lily pads and glints of sunlight |
| Kathmandu Rain | Fine rain falls past pagoda roofs and warm windows |
| Paper Post | Folded paper planes follow a dotted sky route |
| Firefly Trail | Fireflies glow softly around a winding forest path |
| Jellyfish Drift | Translucent jellyfish rise through blue water |
| Saffron Wind | Birds and thin trails of sand cross amber dunes |
| Lantern Valley | Warm lanterns drift above a violet valley |
| Citrus Garden | Leaves and white flowers sway around slices of orange |

## Design the interaction

- Give the header gear a visible accessible label. Use a right-side panel on desktop and a bottom sheet with a pinned mini conversation preview on mobile. Use the existing Material Design 3 controls, spacing and color tokens.
- Show an All chats / This chat switch and the note “Only you can see this background.” Include a wallpaper grid with Built-in and My photos tabs, still thumbnails, readable names, a selected checkmark and an Upload image tile. Provide two columns in compact layouts and three when space allows. Keep Cancel and Save visible.
- Add an **Animate wallpapers** switch in the user's chat appearance settings. Make it a personal master switch across all conversations. Turning it off immediately swaps every live background for its matching still and remains off after refresh, navigation and future selections. Never change other people's settings. For users who have not chosen yet, default to motion only if the OS allows it.
- Respect prefers-reduced-motion, including live system changes. Explain when device settings have paused motion. Plain, the original static wallpapers and uploaded photos remain still. Provide a separate wallpaper intensity slider, a darkening overlay and Reset. Only change the decorative layer. Keep text, reactions, timestamps, input, reply chips and media controls fully opaque and readable.
- Preview changes immediately. Save commits, Cancel reverts. Use default removes the selected chat's override. Switching conversations must preserve drafts, scroll anchors and article editor state.

## Support private image uploads

- Provide a file picker, drag and drop and a mobile gallery option. Accept static JPEG, PNG and WebP up to 8 MiB and 20 megapixels. Reject animated files, SVG uploads, remote URLs, unsupported formats and malformed files. Verify content and dimensions in the trusted processing path. Enforce authentication, ownership, quotas and stored-size limits at the server.
- Normalize orientation, let the user crop, zoom and drag to set a focal point. Preview narrow and wide framing. Downscale to a maximum 2048 px long edge without upscaling, strip metadata and generate a small thumbnail. Run expensive work off the interaction path. Support progress, retry, cancel, replace and remove.
- Keep photos private to their owner. Never send them as chat messages or share them with the group. Use the application's existing private media storage and access controls. If the application protects private media with end-to-end encryption, process locally and encrypt before upload through the existing SDK. The server can validate the encrypted envelope, size and authorization. Validate the actual image before encryption and after decryption on the client.
- Store a private asset ID and normalized focal coordinates. Avoid publicly readable buckets, persistent signed URLs, base64 photo data in the database and image contents in logs. Revoke temporary object URLs and clear cached images on logout. Remove abandoned uploads, checking that no other preference still references an asset.

## Integrate without introducing lag

1. Extend the existing wallpaper allowlist, schema and renderer together. Adapt theme.mjs and chat.css if the earlier kit is present. Keep old values backward compatible. Store wallpaper choice and framing per user and workspace, with optional conversation overrides. Store the master motion preference separately so per-chat overrides cannot bypass it.
2. Render one decorative image behind the scrolling list, positioned absolutely with pointer-events disabled, object-fit cover and a stable focal point. Keep original artwork undistorted. Use the trusted manifest to select one URL. Keep the wallpaper component independent of message renders. Do not restart motion on typing, receiving messages or scrolling.
3. Use only still thumbnails. Load the active animated asset only when the user allows motion, the chat is visible, the document is visible, intensity is above zero and the OS allows animation. A visible preview takes priority over the underlying chat. Replace the animated source with the still file when inactive. Do not hide a running animation under another layer.
4. Avoid per-frame JavaScript, timer loops, filters, full-screen animated blur and layout animation. Use the supplied transform and opacity animations. Prefer stills on constrained devices and when data saving is enabled. Handle failed loads with a still or the selected background color.
5. Cache by stable asset ID. Cancel superseded loads and clean up listeners, observers and object URLs. A failed upload or save must preserve the last working theme.

## Verify the result

Test all 12 wallpapers and their still versions, existing themes, personal scope, two accounts in one group, persistence after reload, light and dark mode, live OS motion changes, hidden tabs, mobile crop, invalid uploads and offline recovery. Profile a long conversation while typing, scrolling and receiving messages with CPU throttling. Verify zero wallpaper animation work when disabled and no repeated image requests per message. Report measured frame times, dropped frames, memory trends and any tests you could not run. Deliver the working code, migrations and setup notes.
