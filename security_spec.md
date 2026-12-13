# Verdant Coach Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: Passenger name, email, and phone inside `/users/{userId}/bookings/{bookingId}` can only be read or written by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Seat Monotonicity & Occupancy Integrity**: Public trip occupancy at `/trips/{tripId}` contains zero PII. Authenticated users creating a booking can add new seat IDs to `occupiedSeats`, but cannot erase existing occupied seats (`existing().occupiedSeats.hasAll(...)` / `incoming().occupiedSeats.hasAll(existing().occupiedSeats)`) or exceed 72 seats.
3. **Immutable Ownership & Timestamps**: `userId` and `createdAt` cannot be changed after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Terminal State Locking**: Once a booking reaches `status == 'cancelled'`, it cannot be mutated again.
5. **Path Hardening & Size Bounds**: Every ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string/list has strict size bounds.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated booking write**: Anonymous caller writes `/users/userA/bookings/b1`.
2. **Unverified email booking write**: Caller with `email_verified: false` writes `/users/userA/bookings/b1`.
3. **Cross-user PII read**: `userB` attempts `get` on `/users/userA/bookings/b1`.
4. **Cross-user list scrape**: `userB` attempts `list` on `/users/userA/favorites`.
5. **Identity spoofing**: `userA` writes `/users/userA/bookings/b1` with `userId: "userB"`.
6. **Shadow / ghost field injection**: `userA` writes `/users/userA/bookings/b1` with extra `isFreeRide: true`.
7. **Timestamp forgery**: `userA` writes `/users/userA/bookings/b1` with client timestamp instead of `request.time`.
8. **Seat erasure attack**: `userA` updates `/trips/trip-1` removing an already booked seat from `occupiedSeats`.
9. **Terminal state resurrection**: `userA` updates a `cancelled` booking back to `confirmed`.
10. **ID poisoning**: Caller writes `/trips/invalid$id!with*spaces` or a 500-char document ID.
11. **Array overflow / DoW**: Caller submits 200 seat numbers in `seatNumbers` (max 6) or 200 in `occupiedSeats` (max 72).
12. **Reminder belonging to another user**: `userA` writes `/users/userA/reminders/r1` referencing `userId: "userB"`.
