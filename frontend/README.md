# SportBooking — Frontend

React + TypeScript + Vite frontend for SportBooking. Includes the marketing
landing page plus authentication (sign in and sign up) backed by the Django API.

Requires Node.js 20.19+ (or 22.12+).

## Commands

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build
npm run preview  # preview the production build
npm run lint     # oxlint
```

## Routes

| Route     | Description                                      |
| --------- | ------------------------------------------------ |
| `/`       | Landing page                                     |
| `/login`  | Sign in                                          |
| `/signup` | Create an account                                |
| `*`       | Redirects to `/`                                 |

Production hosting must rewrite unknown paths to `index.html` so deep links such
as `/login` load the single-page app.

## API configuration

The client defaults to `http://127.0.0.1:8000/api/v1`. Override it when the API
lives elsewhere:

```bash
# frontend/.env.local
VITE_API_BASE_URL=https://api.example.com/api/v1
```

All auth endpoints, token refresh, and user hydration go through the shared
client in `src/lib/api/client.ts`. UI components never call `fetch` directly.

## Auth behaviour

- Endpoints used: `POST /user/signup/`, `POST /user/login/`, `POST /token/`,
  `GET /user/me/`, and `POST /user/logout/`.
- Tokens are kept in `localStorage` when "Keep me signed in" is checked and in
  `sessionStorage` otherwise. Refresh tokens rotate server-side; both tokens are
  replaced after every refresh.
- A `401` triggers one single-flight refresh and one retry of the original
  request. Concurrent `401`s share the same refresh call so a rotating refresh
  token is never consumed twice.
- Incorrect credentials return HTTP `400` (not `401`), so they are shown as a
  form error instead of expiring the session.
- Signup requires a first name, last name, phone number, email, and password.
  Passwords need 8+ characters with upper case, lower case, a digit, and one of
  `@ $ ! % * ? &`. The backend rejects other symbols (`#`, `_`, `-`, spaces,
  etc.), so the form shows a live checklist and names the exact failing rule.
- Phone numbers accept `09…`, `00989…`, `+989…`, and `989…` with optional spaces.
  Signup sends the canonical `+98` form. Login tries `+98` first and falls back
  to `09` because the backend stores whichever format the account was created
  with and looks it up exactly.

## Notes

- Styling: Tailwind CSS v4 (configured through `@tailwindcss/vite`).
- Fonts (Inter + Manrope) and photography are bundled locally, so the page has
  no runtime CDN dependencies.
- Icons: [Lucide](https://lucide.dev).
- Venue, booking, dashboard, and password-reset routes are still placeholders;
  the backend does not provide password reset or email verification.
