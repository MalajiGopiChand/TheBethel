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
