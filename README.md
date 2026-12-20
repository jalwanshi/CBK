# SafarBook v0.5.0

Read [START-HERE.md](START-HERE.md) first. Existing users with owner controls and push should apply 007 only. Its checks run on server writes as well as offline replay. No records are voided by installing the migration. Includes mobile permission setup, map picker, reminder source, booking confirmation without invoice allocation, separate final issue and printing, owner correction for eligible early invoices, closed trip guards and collection reporting. Previous release notes follow.

# SafarBook
 
**Version 0.4.1** moves Plan on map above the Step 3 journey selector.
 
**Version 0.4.0** adds an optional map picker in booking step 3. [Map setup and roadmap](SafarBook-Maps-Roadmap.md).

 
**Version 0.3.0** includes a seven-day Home calendar, trip actions, light and dark empty states and opt-in device alerts. Read [SETUP-PUSH.md](SETUP-PUSH.md) to activate background delivery after migration 005.

Owner-operated vehicle bookings, payments, trip expenses and invoices. React, TypeScript, Tailwind, Vite and Supabase.

**Read [START-HERE.md](START-HERE.md) before switching an existing project.** Finish syncing old devices and back up the database. Core requires migration 004. Archive, restore and owner-verified deletion also require 005_owner_controls.sql. See [verification and limits](PROGRESS.md). Use a publishable key only.

[Release notes and verification](RELEASE.md) · [Original product brief](docs/SPEC.md)
