# Veylora Kotha — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Email addresses, real display names, and photo URLs exist only inside `/users/{userId}` and are strictly readable and writable only by `request.auth.uid == userId`.
2. **Verified Identity**: All writes and sensitive reads require `request.auth != null && request.auth.token.email_verified == true`.
3. **No Self-Assigned Roles**: `users/{userId}.role` must equal `'user'` on create and remain immutable on update. `/admins/{userId}` cannot be written from clients.
4. **Master Gate Membership**: Messages in `/rooms/{roomId}/messages/{messageId}` require parent room lookup confirming `request.auth.uid` equals `participantA` or `participantB`, and creating a message requires room `status == 'active'`.
5. **Terminal State Locking**: Once a room reaches `status == 'ended'`, non-admin clients cannot reopen or update it.
6. **Immutable Messages & Reports**: Chat messages and safety reports cannot be edited or deleted by clients after creation.
7. **Strict Timestamps & Bounds**: Every `createdAt` / `updatedAt` / `lastSeen` uses `request.time`, every string has an explicit `.size()` bound, every ID matches `^[a-zA-Z0-9_\-]+$`, and every array is capped at `<= 5`.
8. **Scoped Lists**: No blanket `allow list: if isSignedIn()`. Every `list` rule evaluates `resource.data`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on User Create**: `{ uid: "u1", ..., isAdmin: true }` — blocked by `hasOnly(...)`.
2. **Self-Assigned Admin Role**: `{ uid: "u1", ..., role: "admin" }` — blocked by `data.role == 'user'`.
3. **Cross-User Profile Read**: User `u2` reading `/users/u1` — blocked by `request.auth.uid == userId`.
4. **Email Spoof Without Verification**: Token with `email_verified: false` writing `/presence/u1` — blocked by `isVerifiedUser()`.
5. **Message in Foreign Room**: User `u3` writing `/rooms/r1/messages/m1` where participants are `u1`, `u2` — blocked by parent `get()` Master Gate.
6. **Message in Ended Room**: Participant `u1` posting a message when `rooms/r1.status == 'ended'` — blocked by room status check.
7. **Reopening Ended Room**: Participant `u1` updating `rooms/r1` from `status: 'ended'` back to `'active'` — blocked by terminal state lock.
8. **Spoofed Sender ID**: User `u1` sending message with `senderId: "u2"` — blocked by `data.senderId == request.auth.uid`.
9. **1MB Message Text Overflow**: Message `text` with `length > 1000` — blocked by `data.text.size() <= 1000`.
10. **ID Poisoning**: Document path with 200-char or special-char ID — blocked by `isValidId()`.
11. **Backdated Timestamp**: Creating room/message with client timestamp instead of `request.time` — blocked by `data.createdAt == request.time`.
12. **Interest Array Overflow**: Creating profile or queue entry with 100 interests — blocked by `data.interests.size() <= 5`.
