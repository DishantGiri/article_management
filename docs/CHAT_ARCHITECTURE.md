# Private Chat Architecture & Operations

## Overview
This implementation adds private, end-to-end encrypted messaging directly inside the existing **Next.js 16 + Prisma (MySQL) + custom WebSocket (`server.ts`)** application—without voice/video calls or live meeting controls.

## Encryption Model
- **Client-side E2EE (`src/lib/chat/crypto.ts`)**: Uses the native browser **Web Crypto API** (`crypto.subtle`):
  - Per-device identity key pair: **ECDH P-256** stored exclusively in browser IndexedDB (`article_mgmt_chat_crypto_v1`). Only the public JWK is registered on the server (`ChatDevice.publicKeyJwk`).
  - Per-conversation symmetric key: **AES-GCM 256-bit** room key, wrapped per recipient device via ephemeral ECDH-derived KEK (`ChatConversationKey`).
  - Message bodies, edits, captions, quoted excerpts, article reference hints, and uploaded media bytes (images, videos, voice notes, documents) are encrypted client-side before upload.
- **No Plaintext Server Storage**: `ChatMessage.ciphertext` and `data/chat-media/*.enc` contain opaque ciphertext only. Server logs, WebSocket relays, and notification payloads contain no plaintext message bodies.
- **Key Rotation & Limits**: Removing a group member deletes their wrapped keys (`ChatConversationKey`). For full Signal/Olm/Megolm double-ratchet crypto, cross-signing, and server-assisted key recovery across fresh devices, consider deploying a private non-federated Matrix homeserver with `matrix-js-sdk` Rust crypto.

## Private Encrypted Media Storage
- Encrypted blobs are stored outside `public/` in `data/chat-media/`.
- Downloads go through `GET /api/chat/media/[id]`, which verifies active conversation membership and streams `application/octet-stream` for client-side decryption.
- Enforced limit: `25 MB` per attachment with MIME allowlist validation.

## Visible Metadata
The server can observe: conversation membership, timestamps, `senderId`, `type` enum, delivery/seen receipt timestamps, group titles/descriptions, and opaque `articleId` references (access-checked per viewer via `/api/chat/articles`).

## Deployment & Rollback
1. Apply database schema: `npx prisma db push` (or create a Prisma migration for MySQL).
2. Ensure persistent writable storage for `data/chat-media/` on the host (or mount a private volume).
3. Ensure HTTPS (`wss://`) and `NEXTAUTH_SECRET` are configured in production.
4. Rollback: revert the app deploy; chat tables are isolated (`Chat*` models) and do not alter existing article, product, link, or commission tables.
