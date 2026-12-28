# Security Specification — Trixie POS

## 1. Data Invariants
1. Every document under `/stores/{ownerId}` and its subcollections belongs exclusively to `ownerId == request.auth.uid`.
2. All writes require verified authentication (`request.auth != null && request.auth.token.email_verified == true`).
3. Every document ID (`ownerId`, `productId`, `customerId`, `orderId`, `movementId`) matches `^[a-zA-Z0-9_-]+$` and has length `<= 128`.
4. Products cannot have negative `salePrice`, `costPrice`, `stock`, or `lowStockThreshold`.
5. Orders contain between `1` and `50` line items (`items.size() >= 1 && items.size() <= 50`), and `items[0]` must be a `map`.
6. Once an order transitions to `status == 'cancelled'`, it is terminally locked and cannot be updated again.
7. `stockMovements` are append-only immutable audit logs (`allow update, delete: if false`).
8. `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on update.

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated read of `/stores/u1/customers`.
2. Cross-tenant write by `u2` to `/stores/u1/products/p1`.
3. Spoofed `ownerId: 'u1'` by authenticated user `u2`.
4. Unverified email account creating a product.
5. Shadow field injection (`isAdmin: true`) on `/stores/u1/products/p1`.
6. Oversized ID poisoning (`1500`-char document ID).
7. Negative product price (`salePrice: -10000`) or negative stock (`stock: -5`).
8. Oversized order `items` array (`> 50` items) or malformed `items[0]: "hack"`.
9. Updating a `cancelled` order back to `completed`.
10. Modifying or deleting an immutable `stockMovements` log document.
11. Client-forged `createdAt` timestamp not equal to `request.time`.
12. Mutating immutable `ownerId` or `orderNumber` on update.
