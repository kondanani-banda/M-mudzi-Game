# Security Specification & Payload-First TDD (`M'mudzi`)

## 1. Data Invariants
1. **Owner-Only Profile & PII Isolation**: `/users/{userId}` holds `email` and `photoURL`. Only `request.auth.uid == userId` with a verified email (`request.auth.token.email_verified == true`) may `get`, `create`, or `update` that profile. Collection `list` on `/users` is denied.
2. **Owner-Only Cloud Save Slots**: `/users/{userId}/saves/{slotId}` belongs strictly to `userId`. Document IDs (`userId`, `slotId`) must pass `isValidId(...)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and `slotId` must be one of `slot_1`, `slot_2`, `slot_3`.
3. **Immutability & Temporal Integrity**: `uid`/`ownerId` and `createdAt` cannot change after creation, and `createdAt` / `updatedAt` must equal `request.time`.
4. **Native Map Storage**: `gameState` is validated as `is map` (never serialized JSON strings) and all strings enforce explicit `.size()` ceilings matching `firebase-blueprint.json`.
5. **Public Neighbor Showcases (`/publicVillages/{villageId}`)**: Keyed by `villageId == ownerId`. Contains zero PII (`email` and `photoURL` are explicitly forbidden by `.keys().hasOnly(...)`). Any visitor may `get` (including checking missing docs) or `list` valid showcase documents (`existing().tier >= 1 && existing().tier <= 3`), while `create`, `update`, and `delete` require `isOwner(villageId)` + `isVerifiedUser()`.
6. **Public Guestbook & Gift Baskets (`/publicVillages/{villageId}/gifts/{giftId}`)**: Verified owners (`isOwner(villageId)`) may read/list their own gift inbox at any time, and visitors may read/list gifts on existing `publicVillages/{villageId}` documents constrained to valid gift kinds. Verified visitors (`request.auth.uid != villageId`) may create bounded, PII-free `PublicGift` entries with `fromUid == request.auth.uid`, `claimed == false`, and `createdAt == request.time`. Only the village owner (`isOwner(villageId)`) may flip `claimed: false -> true` while keeping all other fields immutable.

## 2. The "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated read of `/users/u1/saves/slot_1`**: `auth = null` -> Denied by Master Gate.
2. **Unverified email write to `/users/u1`**: `auth = { uid: 'u1', token: { email_verified: false } }` -> Denied by `isVerifiedUser()`.
3. **Cross-user read on `/users/u2`**: `auth.uid = 'u1'` -> Denied by `isOwner('u2')`.
4. **Blanket list query on `/users`**: `auth.uid = 'u1'` -> Denied (`allow list: if false` on `/users`).
5. **Cross-user list query on `/users/u2/saves`**: `auth.uid = 'u1'` -> Denied by `isOwner('u2') && resource.data.ownerId == request.auth.uid`.
6. **UID Spoofing on UserProfile create**: `uid: 'other_user'` while `auth.uid = 'u1'` -> Denied by `incoming().uid == request.auth.uid`.
7. **Shadow Ghost Field on UserProfile create**: adding `isAdmin: true` -> Denied by `.keys().hasOnly(...)`.
8. **Invalid Document ID Poisoning**: `/users/u1/saves/slot_with_1500_chars` or spaces/slashes -> Denied by `isValidId(slotId)` and `slotId in ['slot_1', 'slot_2', 'slot_3']`.
9. **OwnerId Spoofing on CloudSave create**: `ownerId: 'u2'` in `/users/u1/saves/slot_1` -> Denied by `incoming().ownerId == userId`.
10. **Client-forged timestamp on CloudSave**: `updatedAt: Timestamp(2099)` instead of `request.time` -> Denied by `incoming().updatedAt == request.time`.
11. **Mutating `createdAt` or `ownerId` on CloudSave update**: Denied by `affectedKeys().hasOnly(...)` and immutability checks.
12. **Type/Size Poisoning on CloudSave**: `gameState: "json-string"`, `slot: 99`, or `name` > 40 chars -> Denied by `isValidCloudSave(incoming(), userId)`.
13. **PII / Cross-owner Hijack on `/publicVillages/u2`**: `auth.uid = 'u1'` writing `/publicVillages/u2` or adding `email` field -> Denied by `isOwner(villageId)` and `isValidPublicVillage(incoming(), villageId)`.
14. **Self-gifting / Gift Forgery on `/publicVillages/{villageId}/gifts/{giftId}`**: `auth.uid == villageId` creating own gift, `fromUid != request.auth.uid`, `claimed == true` on create, or a non-owner flipping `claimed` on update -> Denied by subcollection rules.

