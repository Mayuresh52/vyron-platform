# VYRON Database Design — Verified Baseline & Ecosystem Schema

## Verified Baseline Apps
- `accounts`: `User`
- `gyms`: `Gym`, `GymSettings`, `GymMembership`, `WhatsAppMessageLog`
- `staff`: `Invitation`
- `members`: `Member` (`qr_token`, `card_number`, `public_token`, `cp_balance`, `(gym, phone)` unique)
- `memberships`: `MembershipPlan`, `MemberSubscription` (snapshots `plan_name`, `price`, `bonus_cp`, `loyalty_discount`, `loyalty_cp_spent`)
- `payments`: Append-only `Payment` (`is_void`) + sequential `Receipt` (`token`, GST snapshot)
- `attendance`: `Attendance` (`manual`, `qr`, `card`, `device`; `(gym, member, date)` unique)
- `loyalty`: `LoyaltyConfig`, `RewardTier`, append-only `PointTransaction` (`(gym, source_type, reference_id)` unique)
- `trainers` & `workouts`: `TrainerAssignment`, `WorkoutPlan`, `WorkoutPlanItem`, `MemberWorkoutPlan`
- `notifications`: `Notification`
