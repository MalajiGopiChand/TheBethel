# System upgrade progress

## Session 2026-12-11: navigation, reloads, motion, bundle size

### Root causes found and fixed

| Problem | Root cause | Fix |
| --- | --- | --- |
| Tapping a push notification reloaded the whole app | `firebase-messaging-sw.js` called `client.navigate(url)`; the foreground handler used `window.location.assign` | Service worker now `postMessage`s `{type:'NAVIGATE'}`; `NavigationBridge` routes in place with React Router. A new window opens only when no app tab exists |
| Back needed many presses on Attendance / Teacher Activity | Every date or month change pushed a new history entry | Filter changes now use `{ replace: true }`; tab changes still push, so Back steps through tabs |
| Back after logout re-opened a protected page | Logout used a push navigation | Teacher and parent logout use `replace` |
| Teacher home showed "Error loading data" for unrelated errors, then forced a full reload | A global `window.onerror` listener caught every error on the page (including browser extensions), and the button called `location.reload()` | Listener removed; errors come only from the Firestore listeners, and "Try again" re-subscribes them |
| Scroll position lost on Back | `BrowserRouter` has no scroll restoration | `ScrollMemory` saves offsets per history entry in `sessionStorage` (numbers only, no page data) and restores them on Back/Forward; new pages start at the top |
| 1.08 MB main JavaScript bundle | Everything in one chunk; charts loaded at startup | Vendor chunks (`vendor-ui`, `vendor-firebase`, `vendor-dates`); app entry is now 83 KB. Charts load only with the attendance summary page |

### Motion layer (`src/styles/animations.css`)

- Route fade on every page change, without remounting nested layouts (`useRouteTransition`).
- Cards and panels rise in with a short stagger; alerts slide in; badges and the selected bottom-nav icon pop.
- Press feedback on buttons, icon buttons and chips.
- Uses `opacity` and the individual `translate`/`scale` properties only, so existing hover transforms and badge positions are untouched. The route wrapper animates opacity only so fixed bottom bars never jump.
- `prefers-reduced-motion` turns all of it off (existing global rule).
- Add `className="no-motion"` to any card that should not animate.

### Verified

- `npm run build` succeeds; all 61 existing tests pass; no ESLint errors.
- Browser test: `/` → teacher login → sign up → Back → Back → Forward lands on the right screens with one page load total.
- Logged-out direct visit to `/admin/dashboard` returns to the portal chooser; `sw.js`, `firebase-messaging-sw.js` and `manifest.json` are served with JS/JSON types.
- No horizontal overflow at 320, 390, 768, 1366 and 1920 px widths.

### Not verified here (needs a signed-in account or a real phone)

- Signed-in admin/teacher/parent pages were not opened in automation (no test credentials).
- Push delivery on locked phones and closed apps needs a physical device test.

### Still open from the master brief

- Firestore rules tests with the emulator and rules deployment (needs your approval).
- Server-side role checks via custom claims (roles are still read from Firestore documents).
- Remaining hard-coded admin emails in `App.jsx` and `TeacherDashboard.jsx` should move to a Firestore role or custom claim.

## Session 2026-12-11 (later): notification sound, category icons, swipe back

- Each push now carries its category (`attendance`, `dollars`, `homework`, `announcement`, `chat`, `complaint`, `schedule`, `finance`, `student`, `teacher`, `report`) with a matching colour icon (`public/notify/<kind>.png`) and status-bar badge (`public/notify/badge-<kind>.png`).
- Sound: pushes ask the OS for its notification sound and vibration (`silent: false`, `renotify`, vibrate pattern; `sound: default` for Android/iOS native tokens). Browsers do not allow a custom sound file for web push. When the app is open, a short two-note chime plays (Web Audio, unlocked on first tap).
- The staff notification drawer shows the category icon beside each entry.
- Swipe right from the left edge (28 px) to go back, with an arrow bubble that turns solid when the swipe will commit (90 px). Only active when there is in-app history. Disabled in iPhone Safari outside the installed app, where iOS already provides the gesture. Add `no-swipe-back` to any element that needs its own left-edge drag.

## Session 2026-12-11: Teachers Live Chat

- "Pillars of Sunday School" renamed to **Teachers Live Chat** (header and home tiles).
- WhatsApp-style chat: name colours, grouped bubbles, day separators, typing indicator in the header, jump-to-latest button with unread count, "Load earlier messages".
- Tap and hold (or right-click / hover chevron on desktop) for Reply, Copy, Edit (own text) and **Delete for everyone**. Teachers delete their own messages; admins can delete any. Delete is an update that keeps a "This message was deleted" placeholder and erases the text, photo and voice data, so no Firestore rule change was needed (rules already allow senders to update their messages). Edits and deletes do not send notifications.
- Photos: any size is accepted and compressed on the phone to a chat-sized JPEG under 700 KB (it used to reject anything over 600 KB, i.e. most phone photos). Tapping opens a full-screen viewer with download (opening the image in a new tab was blocked by browsers).
- Voice notes: up to 2 minutes, custom player with play/pause, seek and duration; only one plays at a time.
- Chat background now uses the local `/admin-chat-pattern.svg` instead of an external image.

## Session 2026-12-11: professional notifications, chat retention

- Root cause of the plain square badge and logo icon: pushes included a top-level `notification`, so the Firebase SDK displayed them itself and our icons/badges were not applied. Web pushes are now **data-only** and `firebase-messaging-sw.js` draws every notification: category icon, white status-bar badge, sound, vibration, Open button. Native app tokens still get `android`/`apns` system notifications.
- Wording: "Present today · Gopi" / "Marked absent · Gopi" / "Attendance corrected · Gopi" with "Gopi was marked present for Sunday School on Sunday, 1 November 2026."; dollars "+10 dollars · Gopi" with reason and new total, and deductions. "Today" is judged in India time.
- Chat retention: `api/chat-cleanup.js` runs nightly via Vercel Cron (`30 21 * * *` UTC ≈ 3:00 AM IST) and deletes chat messages older than the first day of the month two months back (India time). In April, January and older is removed. Logic in `server/chatRetention.js`, tested in `tests/chat-retention.test.mjs`. Set an optional `CRON_SECRET` env var in Vercel to require Vercel's signed cron header.

## Session 2026-12-11: weekly homework, history, parent home, readability

- **Absent alerts** use their own `absent` kind with a red ✗ clipboard icon; they still open the attendance section.
- **Homework window** (`src/utils/homeworkWindow.js`, tested): an assignment shows on the teacher, admin and parent pages until the first Sunday 10:00 AM IST at least 24 h after it was set, then appears only in **Homework History** (`/teacher/homework-history`). No homework is deleted. History filters by class and location (URL-backed so Back restores them), with counts and week grouping.
- **Spelling**: "Gandhiji Conly" is shown as "Gandhiji Colony" everywhere (`src/utils/places.js`), including exports. Saved records keep the original value so filters, homework matching and exports stay linked; no data migration was needed. No other misspellings were found in the UI text.
- **Readability**: shared teacher/parent pages always render in light mode (admins in dark mode saw white text on light cards, ~1:1 contrast). Fixed the dark-mode podium winner card, dim dark-mode labels, finance fields with hard-coded white backgrounds, and colours below WCAG AA (success chip green, admin red, calendar "outside" days, avatar green). An automated contrast audit of 22 admin pages (dark) and 16 teacher/parent pages (light) now reports no failures.
- **Parent home** redesigned with the same features: child card with attendance %, dollars and Sunday streak; last-Sunday status; recent Sundays strip; shortcuts (child details, homework, leaderboard, complaints); recent dollars; announcements. English and Telugu.

## Session 2026-12-11 (afternoon): finance alerts and flowing motion

- **Offering/expense alerts (admins only)** name who recorded it, the amount, the category (offering or expense, place and reason) and the totals for that place today and this month. Edits show old → new amount; deletions say so; no alert when nothing meaningful changed (`financeMessage`, tested).
- **Flowing motion** for admin, teacher and parent portals: slow drifting colour wash behind pages (transform-only layer), flowing gradient and sheen on the attendance and child cards, rings that fill up, numbers that count up (`CountUp`), slow church-banner drift, shining winner card on the podium, tiles that lift on hover. All of it is off under prefers-reduced-motion.

## Session 2026-12-15: security, notifications, backup, Sunday tools, speed

### 1. Security rules (in repo; deploy with `firebase deploy --only firestore:rules`)
- Parents read only their own child's `students` record (and its website-activity record); staff read all.
- Parents cannot change the Student ID their account is linked to (admin only).
- Teachers Live Chat (`chats/**`) is staff-only; messages must be sent as yourself; only the sender or an admin can edit/delete.
- `teachers` profiles (phone, email) are readable by staff and the teacher; `attendance*` by staff only.
- Admins can now also be added from **Settings → Admins** (`admins/{uid}`); built-in admin emails still work. Admin login accepts listed admins.
- Parent sign-up checks the roll number through `/api/account` (`verify-student`), and the parent Leaderboard loads names/classes/dollars for the child's area from `/api/account` (`leaderboard`), so parents never read other children's records.
- The app works with both the old and new rules, so the site can deploy first and the rules after.
- Rules tests: `npm run test:rules` (needs Java; starts the Firestore emulator).

### 2. Turning notifications on
- `NotificationSetupCard` appears on the admin, teacher and parent home screens until notifications are on (can be put off for a week). It handles: not asked yet (Turn on), blocked (how to unblock in Chrome), iPhone in Safari (add to Home Screen first), on (hidden).
- Settings (admin), My Profile (teacher) and Profile (parent) always show the state, with **Send test** once on (`/api/account` `test-notification` reports how many devices it reached). English and Telugu for parents.

### 3. Backups
- Settings → **Backup** downloads students, parents, teachers, admins, homework, announcements, timetables, teacher progress, complaints, offerings, expenses and attendance as one JSON file (optionally the live chat). Timestamps are ISO strings. Shows a reminder after 30 days without a backup from that device.
