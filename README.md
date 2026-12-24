# Air Clock

The most customizable clock for any screen: a phone on the nightstand, a TV on
the wall, a Raspberry Pi in the hallway. Every design is a link.

```
https://airclock.net/?z=tokyo,nyc,london&ls=code     three cities with zone codes
https://airclock.net/?p=analog&t=light               a preset, on a light theme
https://airclock.net/?p=nightstand                   dim, warm, kiosk, low power
https://airclock.net/?p=daynight                     bright by day, a dim red clock after sunset
https://airclock.net/?p=rainy                        rain on the glass, a serif clock, the forecast
https://airclock.net/?bk=lava&wx=snow                quick params work for ambience too
https://airclock.net/#d=…                            any design at all
```

Press `E` (or tap **Customize**) to edit any of them on the screen itself, and
`?` for help. The looks are in the [gallery](https://airclock.net/presets); every
option, quick param and city is listed at [/reference](https://airclock.net/reference),
which is generated from the same schema the app runs on.

## This is v2

v2 is a rewrite. Compared with v1:

- **Designs, not settings.** A design is a list of widgets (clocks, dates,
  weather, countdowns, timers, text, calendars, your calendar's events, a day
  timeline, the sky tonight, the solar system, the moon, day and night, progress,
  the logo) placed in nine slots, plus a theme. Any number of clocks, each with its
  own zone, face and options.
- **Or placed freely.** Layout: Free puts each widget in a box on a 24 × 24 grid
  instead, anywhere and any size, overlapping if you like. Widgets near an edge
  line up with it. On a screen of another shape the grid stretches, or keeps its
  shape and centers. Each widget keeps its slot, so Auto puts everything back.
- **The time fills the screen.** The center measures its widgets and picks the
  arrangement and size that give the biggest type at the chosen fill. Corners
  scale with the viewport and shrink to fit on narrow screens.
- **Links that read well.** `toUrl` writes quick params whenever they rebuild the
  design exactly, and falls back to the whole design, deflated, in `#d=`.
- **World-clock details.** Zone codes people recognise (IST for Kolkata, not
  "GMT+5:30"), "Tomorrow" markers, hours from local, a sun or moon for day and
  night, dimming outside working hours.
- **Built for screens that stay on.** One shared ticker aligned to the second,
  animation frames only while a hand sweeps, nothing while the tab is hidden, a
  low-power mode that updates once a minute, wake lock in kiosk mode, offline
  support, and a reload when a new version is deployed.

- **An editor on the clock itself.** Click a widget to get its options, drag
  it to any of the nine slots, resize it from the corner, with the scroll wheel
  or a pinch, and undo anything. In a free layout, drag it anywhere and resize it
  by any edge or corner, a cell at a time, with guides where it lines up with
  the others or the middle; the arrow keys move it a cell and Shift with an arrow
  resizes it. Line it up, bring it to front and send it back from its panel. Built for a laptop and a phone alike (on a
  phone it is a bottom sheet and the clock re-fits above it).
  - Options are generated from the schema: the common ones first, the rest
    under "More options".
  - Places come from a search over about 540 bundled cities, aliases (Bombay,
    Saigon) and IANA zones, plus every town of 5,000 people or more from
    airclock.net's own list (`public/places`, built from GeoNames by
    `node scripts/places.mjs`), fetched by first letters.
    A clock keeps the name you picked.
  - Color palettes, swatches and a contrast check with a one-tap fix.
  - Live thumbnails of every preset and widget, a preview on six device
    sizes, a share sheet with a QR code, and designs saved in this browser.
    Thumbnails are built one after another as they scroll into view and keep
    to the minute, so a slow TV or tablet stays responsive with dozens open.
  - The editor loads only when opened: the clock page stays under 48 KB of JS,
    and every page shows the time within 2 s with the processor slowed six
    times, as on a cheap TV.

- **A look for every screen.** Twenty-eight faces (the four space faces below, the
  ways to tell time after this, and digits, split-flap cards, 7-segment LED, dot
  matrix, a word clock or the time as a sentence, a dial) and six dials (classic, minimal, railway with the red second hand that waits at
  12, chronograph, Roman, Bauhaus), with hand shapes, hand colors and eased,
  sweeping or railway second motion. Digits can fade, slide, roll or flip as
  they change.
  - A progress widget: how far through the day, week, month and year, as rings
    or bars.
  - 25 self-hosted fonts and any Google Font by name, with weight, width, letter
    spacing, color, accent, gradient text and glow per widget.
  - 20 palettes, a theme that turns light at sunrise and dark at sunset,
    and backgrounds: gradient, a slowly drifting aurora, the sky as the sun
    moves, or a picture with blur and dim.
  - Motion stops in low power and when the system asks for reduced motion.

- **Ways to tell time.** Faces that show the time as a picture to be read, each
  with reading help, so a strange clock is still a clock:
  - **Linear**: tracks for the hours, minutes and seconds, straight or bent into
    rings, drawn as lines, bars, gradients, or liquid rising in three tubes.
  - **Sky band**: today as one band, colored as the sky is where the clock is
    from the real sunrise and sunset, with a marker at now.
  - **Chroma**: the hour is a hue, twelve round the color wheel, and the
    minutes its shade; on the face, or washing the whole screen. Or, with its
    hex code on, 10:42:07 paints #104207.
  - **Binary**: binary-coded digits, or true binary with a row each for hours,
    minutes and seconds.
  - **Equation**: each minute, a sum for the hour and one for the minutes, easy
    (6 × 7), medium ((2 + 5) × 6) or hard (√49 × 6, 4! + 18). The same sums on
    every screen at the same minute; the answers appear halfway through it.
  - **Fibonacci**: squares of 1, 1, 2, 3 and 5. The warm ones add up to the
    hour, the cool ones to the minutes in fives, and a split one counts for
    both; dots count the minutes between.
  - **Numerals**: Roman (N, nulla, for zero); Babylonian base 60 in wedges, a
    digit each for hours, minutes and seconds; or Maya base 20 in dots, bars
    and shells.
  - **Decimal**: the day counted another way: percent gone, French decimal
    time (10 hours of 100 minutes), 1,000 beats, or Unix seconds.
  - **Polygon**: a corner for each hour, a triangle at 3 up to twelve corners
    at 12 (a ring at 1, a lens at 2), its outline drawn round by the minutes.
    Or petals: the curve r = |cos(hθ/2)| has a petal for each hour, drawn by
    a pen that goes once round in the hour.
  - **Sundial**: a garden dial where the clock is, the gnomon's shadow cast
    by the real sun, on lines of sun time or lines set so the shadow reads
    clock time; at night a dashed line for the sun and a moon shadow.
  - **Candle** and **Hourglass**: a candle clock that burns a ring an hour,
    and sand that runs through each hour and a glass that turns over on it.
  - **Ouroboros**: a serpent whose head is the hour hand and whose body grows
    a scale a minute until it bites its tail.
  - **Old hours**: day and night each in twelve unequal hours from the real
    sunrise and sunset: the planetary hours, Japan's temple hours with their
    animals and bells, or the monastic hours.
  - Physics, where the time decides how things stand and the physics only
    moves them there, for the few seconds a change takes:
    - **Ball clock**: steel balls ride a lift each minute and roll onto three
      rails that count minutes, fives and hours; a full rail tips, its balls
      run back to the tray and one rolls on to the rail below.
    - **Sand**: digits of falling sand. When a digit changes, the sand that
      no longer fits falls out and fresh sand pours in; or the whole screen
      is sand with the time pressed into it, collapsing and refilling.
    - **Movement**: an open watch movement whose wheels turn at their true
      speeds, the balance beating five times a second.
    - **Sunlit wall**: the whole screen is a wall, and light from a window
      behind you falls on it where the real sun puts it, with today's path
      and its hours; moonlight at night.
    Previews, low power and reduced motion show them settled, and a still
    screen costs nothing between changes.
  - Reading help on each: the picture alone, marks and numbers to read it by,
    or those and the plain time. A tap (or OK on a remote) shows the time in
    digits for four seconds, or it can do so every minute. A screen reader
    always hears the plain time. The editor says how to read each face and
    how closely: Chroma to five minutes, its hex code to the second.
  - Each face is its own chunk, and its options join the clock's only when a
    design uses one. Every one of them reads back right for all 1,440 minutes
    of a day (tests/tell.test.ts, tests/tell-math.test.ts,
    tests/tell-shape.test.ts; Equation's sums are read back from their
    written text, and the sundial and old hours are checked against real
    sunrises and the equation of time). SVG and CSS only, so old TVs draw
    them; Sand draws on a canvas, as Stardust does. The ball clock's rails,
    the sand, the watch's gear train and where the light falls are checked
    in tests/tell-physics.test.ts.

- **Clocks that do things.**
  - Countdowns and count-ups to any moment in any zone (the next New Year
    by default), with an optional message once it has passed.
  - A timer, a Pomodoro cycle and a stopwatch with laps. A running timer
    survives a reload, and it rings with a soft bell.
  - Text: your own lines, rotating on a schedule, or a bundled set of quotes.
  - A month calendar (one to three months, ISO week numbers, weeks from Monday
    or Sunday) and a day timeline with your blocks, daylight and a now marker.
  - Weather: feels-like, rain chance, UV, air quality, a 24-hour sparkline, up
    to seven days ahead, the sun's arc and the moon's phase. It says when a
    reading is old or the screen is offline.
  - Scenes: up to eight extra looks in one link, each with its own theme,
    layout and widgets. They switch on their own by time of day, weekday,
    sunrise and sunset, or the screen's orientation, and by tap, swipe or the
    arrow keys.
  - Care for screens that never turn off: a slow pixel shift against burn-in,
    true-black OLED mode, dimming at night or on set hours, screen-off hours
    with tap to wake, and an optional chime on the hour or quarter hour.
  - Every new widget loads only when a design uses it.

- **Ambience and the nightstand.**
  - Weather on the screen itself: rain, snow, a storm with lightning, fog,
    drifting clouds, or a night sky with the moon in its phase. Live (from the
    forecast, leaning with the wind) or a fixed mood, over any background.
  - Four generative backgrounds drawn on the GPU at low resolution: flow, lava,
    waves and contours, in the design's own colors. They
    hold still in low power and with reduced motion, and pause when hidden.
  - A photo frame: picture links, or photos kept on this device (IndexedDB,
    never uploaded), changing on a schedule with a crossfade and a slow pan and
    zoom, and a soft shade behind the time. Screens in sync show the same photo.
  - Sky tonight: golden hour, moonrise and moonset with the phase, the planets
    up after dark and where to look, the next meteor shower and the next
    eclipse, all worked out on the device.
  - A bedside mode (the alarm-clock button, or `A`): alarms kept on this
    device with weekday repeats, a sunrise that brightens the screen over the
    last 30 minutes, a sound that rises gently, tap to snooze and hold to stop,
    and skip-the-next. Sleep sounds (rain, waves, wind, fire, brown noise, or
    whatever the weather is doing) with a fade-out timer, a swipe for
    brightness, and a clock that says the time when tapped. The sheet says
    plainly that a web page can only ring while it is open.
  - Text with live values picked from a menu: `{greeting}`, `{weekday}`,
    `{sunset}`, `{daylight}`, `{moon}`, `{daysleft}` and more.
  - **Surprise me** in the editor: a palette, font, face and background that go
    together, in one tap; undo brings yours back.

- **Space.** Everything here is worked out on the device from real positions.
  - Four faces that tell the time dramatically: **Orbit** (the hour and the
    minute as planets round a sun, the seconds a moon), **Constellation**
    (digits drawn as star figures that redraw themselves as the time changes),
    **Eclipse** (black digits in front of a breathing corona) and **Stardust**
    (digits of glowing particles that burst and gather into the next digit).
  - Any clock can tell **Mars time** (Coordinated Mars Time, with the sol
    number) or **star time** (local sidereal time).
  - Widgets: the **solar system** now (or run at a day a second), **tonight's
    moon** painted from its real seas and craters with its phase and the next
    full moon, and **day and night** on a world map with twilight and city
    lights.
  - Backgrounds: the **night sky** over your city (1,655 stars, the
    constellations, the Milky Way, the planets and the moon, with twilight
    where the sun is near the horizon), the **solar system** slowly circling,
    the **Earth** by day and night, a **nebula**, and the view **from orbit**
    at sunrise.
  - 57 presets in eight gallery groups, each checked at six screen sizes. Links
    to the 35 retired in December 2026 open the nearest one kept.

- **Easy to start.** A first visit to the plain address opens a start screen:
  eight live looks, Make your own, Just the time, and Keep this screen on (a wake
  lock held on this device, separate from kiosk mode). A shared link skips it.
  `?` opens help: how designs and links work, every key, and short guides for a
  TV, an iPad by the bed and a kiosk screen. The gallery is grouped by kind, a
  wrong address gets a page that leads back, and shared links show a card image
  (`npm run card` draws it).

- **A phone for a remote, your calendar, and a count of open screens.** The only
  parts with a server, a small Cloudflare Worker (`worker/index.ts`) that answers
  `/api/*` and nothing else:
  - **Edit from your phone.** The phone button beside Customize (or Pair a phone
    under Share, or Set it up from your phone on the start screen) shows a QR code
    and an eight-character code. Scan it or type it at `/pair`, and the phone opens
    the editor on the screen's design; every change shows on the screen at once,
    and the screen's own changes show on the phone. Both hold a WebSocket to a
    Durable Object named by the code, which keeps only the latest design link
    (forgotten after 30 days unused) and says who is connected. Each side
    remembers the last design they agreed on, so after a reload or an outage the
    side that changed something wins. The screen stays paired until Stop pairing,
    which ends the room for everyone, so the old code stops working (`worker/room.ts`).
    A screen that can't hold a WebSocket (the Roku app, to come) asks
    `GET /api/pair/CODE/now` instead: it gets `{ link, remotes }`, counts as a
    connected screen for 30 seconds, and a phone that finds it with no design yet
    starts it with its own.
  - **In the store apps.** Each app (Android and Google TV, Fire TV, Samsung, LG,
    iPhone) shows airclock.net itself, opened with `?app=` and its platform
    (`android`, `androidtv`, `firetv`, `vega`, `tizen`, `webos`, `ios`), so every
    change reaches the apps with the site and the offline cache keeps the clock
    running. The head loader remembers the platform on the device (`?app=web`
    forgets it), marks `<html>` with `app` and `data-app`, and gives the TV apps the
    TV interface. Inside an app the Support link, the fullscreen button and
    browser tips go (anything marked `web-only`), Help sets up that screen, Keep
    this screen on asks the app through its bridge (`{ t: 'awake', on }`, see
    `src/lib/app.ts`), and counted screens say which app they run in. An app's
    Back asks the page first (`AirClock.back()`): it closes what is open, and only
    when nothing was does the app go back a page or leave. Apps reopen the clock's
    last address, which carries its design. The first app is for Android
    (`android/`, below).
  - **Events.** A widget with what's next on any calendar that has an `.ics` or
    `webcal://` address (Google, iCloud, Outlook): Today, Tomorrow, weekdays,
    all-day events, what's on now, and places. The Worker fetches the file (most
    calendar servers don't let a page read them), checks it is a calendar, caps it
    at 5 MB and caches it for five minutes; the device reads it (`src/lib/ics.ts`:
    time zones, Windows zone names, repeats with BYDAY, BYSETPOS, COUNT and UNTIL,
    exceptions and moved instances), refreshes every 15 minutes and keeps the list
    for a reload or an outage. Until an address is set it shows sample events. The
    address is part of the link, and Share says so. With accounts on, the widget
    can show **Your calendars** instead (below), which keeps no address in the
    link.
  - **Counting open screens.** To learn how many screens run Air Clock and on what,
    the built clock (`src/lib/count.ts`) posts to `/api/count` when it opens and
    once an hour while it is open and in view: the kind of screen (TV, computer,
    tablet, phone), its starting look (a preset id, `custom` or `default`), hours
    open, and whether it is an old browser. No cookies, no IDs; the Worker adds the
    country and adds each ping to an hourly total in a Durable Object's SQLite
    (`worker/stats.ts`), kept 400 days. Screens with Global Privacy Control or Do
    Not Track, automated browsers, and screens switched off on `/privacy` never
    ping. To stay inside the free Worker plan, pings are sampled once screens are
    many: each answer says how often to ping (1, 1/2, 1/4…, aiming at 1,500 pings
    an hour), and each ping counts for 1/rate.
  - **Stats** at `/stats` (unlinked, not indexed): screens open each hour over two
    weeks, opens each day over 30 days, and the last week by kind of screen, look,
    country, time open and browser. It needs the `STATS_KEY` secret: in Cloudflare,
    Workers & Pages → airclock → Settings → Variables and Secrets, add a secret
    named `STATS_KEY`, then enter the same value on the page (kept in that browser).
    Until the secret exists, `/api/stats` answers 404.
  - **Privacy** at `/privacy` says all of this in plain words and has the switch
    that stops counting a screen. Linked from Help and every site page's footer.
  - **Support Air Clock.** `SUPPORT_URL` in `src/lib/support.ts` puts a quiet
    link in Help and the site pages' footers; never on the clock itself. Empty,
    it shows nowhere. It is a Stripe pay-what-you-want link on the Air Clock
    account ($5 suggested, $3 to $300), set up in Stripe's dashboard.
  - **Contact.** `CONTACT` in the same file is the address shown in Help, on the
    privacy page and in the site pages' footers (hello@airclock.net, forwarded by
    Cloudflare Email Routing).
  - **Accounts** (built, parked). Air Clock is staying a free clock with no
    accounts, so accounts and everything below that needs them (Your calendars,
    synced designs, My screens and Air Clock Plus) stay switched off. The code
    and its checks are kept in case any of it comes back. `/account` signs in three ways, none of
    them a password: a **passkey**, **Sign in with Google**, or a six-digit
    **code by email**. An account can have several of each; a Google account whose
    verified email matches an account joins it. The Worker keeps them in two kinds
    of Durable Object (`worker/accounts.ts`): one `Directory` that finds an account
    by email, passkey or Google account and holds sign-in codes (hashed, 10
    minutes, 5 tries), one-use passkey and Google challenges and rate limits (5
    codes an hour per address, 20 per IP, 2,000 a day in all); and an `Account`
    per account with its sessions, passkeys and Google accounts. Signing in sets
    one cookie, `__Host-ac_s` (HttpOnly, Secure, SameSite=Lax, 400 days, renewed
    daily), holding the account id and a secret the Account keeps only a hash of.
    Every POST must come from this site's own origin. The page offers Sign out,
    Sign out everywhere, removing any way in, and Delete my account. Pure helpers
    (codes, cookies, the Google ID token, PKCE) are in `worker/auth.ts`.

    Until the Worker variable `ACCOUNTS` is `on`, only `/api/auth/config` answers
    (saying they're off) and the page says accounts are coming. Before switching
    on:
    1. **Email.** In Cloudflare's dashboard, onboard airclock.net for Email
       Sending; codes come from hello@airclock.net through the `EMAIL` binding.
    2. **Google.** In Google Cloud, make an OAuth client (Web application) with
       the redirect URI `https://airclock.net/api/auth/google/callback`, then in
       Cloudflare add the variable `GOOGLE_CLIENT_ID` and the secret
       `GOOGLE_CLIENT_SECRET`. Without them the page just doesn't offer Google.
    3. **Calendars.** Add the secret `CALENDAR_KEY`, 32 random bytes in base64
       (`openssl rand -base64 32 | npx wrangler secret put CALENDAR_KEY`). Without
       it Your calendars stay off. For Google Calendar, also add the redirect URI
       `https://airclock.net/api/calendars/google/callback` to the same OAuth
       client and the **Google Calendar API** to the project, and add the scope
       `calendar.readonly` to the consent screen. Google treats it as sensitive:
       until Google verifies the app (a review of a week or two, with a video of
       the consent screen), at most 100 people can connect, and in Testing mode
       their tokens last 7 days.
    4. **Plus.** Set up Stripe as under Air Clock Plus below. Without it the
       Account page says Plus is coming, and only addresses in `PLUS_EMAILS`
       have synced designs, My screens and Your calendars.
    5. **Privacy page.** Say what signing in keeps, what Google learns, what
       Your calendars keep and fetch, and what Stripe sees when you buy Plus.
    6. Add `"vars": { "ACCOUNTS": "on" }` to `wrangler.jsonc` and deploy.
  - **Your calendars** (built, switched off with accounts; needs Plus). The Account page keeps up to 20 calendars with the account:
    `.ics` or `webcal://` addresses, checked and named by the calendar's own name,
    and calendars from **Google Calendar**, connected with Google's consent
    screen for reading calendars only (`worker/calendars.ts`, `worker/google.ts`).
    A connected Google account's main calendar is shown at first; Choose calendars
    lists the rest. Addresses and Google's tokens are sealed with AES-GCM under
    `CALENDAR_KEY`, each bound to its account and use (`worker/seal.ts`), and never
    sent back to a page: the list shows only an address's host. An Events widget
    set to Your calendars asks `/api/calendars/events`, which fetches every
    calendar (addresses through the same cache as `/api/ics`, `worker/feeds.ts`;
    Google's events through the Calendar API, renewing its token as needed and
    retrying once with a new one, `worker/gcal.ts`), drops cancelled and declined
    events, and answers one list in time order, with any calendar it couldn't
    read named. A screen not signed in shows a link to sign in instead. When
    Google stops a token, the Account page says to connect again. Disconnecting a
    Google account, or deleting the account, asks Google to revoke its token.
  - **Synced designs** (built, switched off with accounts; needs Plus). A browser signed in
    keeps its saved designs (up to 60) in step with the account, so Your designs
    in Customize, under Start from and in the gallery are the same on every
    browser signed in to it. The browser's side (`src/lib/sync.ts`) marks a saved,
    renamed or deleted design and sends it a moment later to `/api/designs/sync`
    (`worker/designs.ts`), which merges it with the account's (each design wins
    by its latest change; a deletion leaves a marker for 90 days so an older copy
    can't bring it back; `worker/design-sync.ts`) and answers the whole list. It
    also syncs when Customize or the gallery opens. Only a browser that has
    signed in on the Account page syncs, so others make no request. Signing in
    brings the designs already saved in that browser into the account, and the
    page says how many. Signing out takes the account's designs off the browser;
    after Sign out everywhere, other browsers let go of them the next time they
    sync. Deleting the account leaves the browser its copy.
  - **My screens** (built, switched off with accounts; needs Plus). A phone signed in and
    editing a screen by its code offers Add to My screens; `/screens` also adds
    one by its code. Either way the screen must be on: its room (`worker/room.ts`)
    takes an owner, stops expiring, gives the screen a key of its own (kept with
    its pairing in the browser, only a hash in the room), lets go of phones that
    came with the code and turns new ones away. From then on only that screen,
    with its key, and the owner's account reach it: the owner edits through
    `/api/screens/CODE/live`, a connection the Worker opens for the account
    (`/?screen=CODE` in the browser), from anywhere, also while the screen is off
    (it shows the change when it's back). `/screens` lists them (up to 20) with
    names (a new one is named by its kind: TV, Computer, Tablet or Phone), whether
    each is on or when it was last on, Edit, Rename and Take out, and sends one of
    Your designs to several at once (`worker/screens.ts`; the account keeps only
    codes and names). Taking a screen out, or deleting the account, ends its
    room: a screen that's on stops pairing at once and says why, and one that's
    off does when it next opens. Stop pairing on the screen does the same from
    its end.
  - **Air Clock Plus** (built, switched off with accounts). $19 once, for synced
    designs, My screens and Your calendars; everything else stays free. A
    signed-in account without Plus sees Get Plus on the Account page, and an offer
    where those features would be (`/screens`, Add to My screens); the Worker
    answers their requests with 402. Get Plus asks `/api/plus/checkout`
    (`worker/plus.ts`), which makes a Stripe Checkout Session with **Managed
    Payments** (Stripe is the seller of record: it charges and files sales tax and
    VAT, and handles fraud, disputes and receipts) for the Price with the lookup
    key `air-clock-plus`, tied to the account, and sends the browser to Stripe.
    Back on `/account?bought=…`, the page asks `/api/plus/confirm`, which reads the
    session from Stripe, so Plus is on at once; Stripe's webhook
    (`/api/stripe/webhook`, signature checked, `worker/plus-shape.ts`) says the same
    and later says if a payment was refunded in full or lost to a dispute, which
    ends Plus. A purchase counts only with the kind of key it was made with, so
    sandbox purchases stop counting once the live key is in; sales on the Support
    Air Clock link never count. Signing in anywhere brings Plus along; buying
    twice is refused. Addresses in the secret `PLUS_EMAILS` (separated by commas)
    have Plus without buying it: the owner, and Google's reviewers. To sell:
    1. In Stripe, turn on Managed Payments (Settings → Managed Payments; Stripe
       reviews eligibility). Test in a sandbox first.
    2. Make a product "Air Clock Plus" with a tax category eligible for Managed
       Payments (software, personal use) and a one-time Price of $19 with the
       lookup key `air-clock-plus`.
    3. Add a webhook endpoint `https://airclock.net/api/stripe/webhook` for
       `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
       `charge.refunded` and `charge.dispute.closed`.
    4. In Cloudflare add the secrets `STRIPE_SECRET_KEY` (a restricted key that
       can write Checkout Sessions and read Prices is enough) and
       `STRIPE_WEBHOOK_SECRET` (the endpoint's signing secret, `whsec_…`).
  - **Weather through airclock.net** (built; screens still use Open-Meteo).
    `/api/weather?lat&lon&tz[&units=f]` answers in the shape screens already read
    from Open-Meteo (`worker/weather.ts`, `worker/weather-shape.ts`). The hours and
    days come from MET Norway's forecast (no key; named in each request with our
    contact address; each place kept 30 minutes in the Nordics and 3 hours
    elsewhere, asking "has it changed?" after that). OpenWeather's free plan adds
    now (every 30 minutes), the chance of rain outside the Nordics (its 5 day / 3
    hour forecast, every 3 hours; MET gives chances only in the Nordics) and, at
    `/api/weather/air`, the US and European air indexes worked out from its
    pollutants (hourly). Without OpenWeather, now comes from MET and chances are
    left blank. Places are rounded to about 1 km first, so nearby screens share
    answers. Every call to each source is counted; refreshes stretch past 80% of
    OpenWeather's million calls a month. Every hour (the cron in
    `wrangler.jsonc`) the Worker asks both ours and Open-Meteo about 15 cities and
    keeps two weeks of answers; `/stats` shows the calls and how far apart the two
    are, city by city (`worker/weather-compare.ts`). OpenWeather needs its key as
    the secret `OPENWEATHER_KEY` (a free key from openweathermap.org; in
    Cloudflare, Workers & Pages → airclock → Settings → Variables and Secrets).
    Screens switch when `OURS` turns true in `src/lib/weather-source.ts`; one
    device can try it first with `localStorage.setItem('ac:wx-from', 'airclock')`.

- **Old screens too.** The page is compiled for Chrome 69, Safari 12 and Firefox
  68, so an old iPad or a smart TV can be the clock. A few lines in the page's
  head test the browser; one without `color-mix()` or `OffscreenCanvas` also
  loads a small runtime (`src/legacy/runtime.js`, about 5 KB gzipped, never sent to an
  up-to-date browser) with:
  - polyfills for what the app calls: `globalThis`, `structuredClone`, `.at()`,
    `replaceAll`, `ResizeObserver`, `IntersectionObserver`, pointer events from
    touches, `<dialog>`, and a few more;
  - `color-mix()` worked out per element, for stylesheets and inline styles,
    and again for the parts of the page that change;
  - a check for variable fonts laid out at a fraction of their width (Chromium
    69 on Linux, the base of some TVs), which hands those to the screen's fonts.

  At build time (`src/legacy/build.mjs`) every stylesheet gets fallbacks that
  change nothing in a new browser: copies of Svelte's scoped rules without
  `:where()`, margins for flex `gap`, `vh` for `dvh`, `vw` for container units,
  plain sizes for `min()`/`max()`/`clamp()`, longhands for `inset`, and
  `transform` for `translate`, `rotate` and `scale`. The presets are checked in
  Chromium 69, 79 and 87.

[docs/parity.md](docs/parity.md) maps every v1 option onto v2.

## Keyboard

`E` edit · `F` fullscreen (or double-click the clock, or the button beside
Customize) · `T` theme · `H` 12/24 hours · `S` seconds ·
`D` date · `K` kiosk · `+` `−` size · `P` presets · `A` bedside (alarms and
sleep sounds) · `←` `→` previous or next scene · `?` help

In the editor: `Ctrl/⌘ Z` undo · `Ctrl/⌘ Shift Z` redo · `Ctrl/⌘ D` duplicate ·
`Delete` remove · arrows move a widget picked on the clock to the next slot ·
`+` `−` resize · `Esc` deselect, then close

### TV remotes

A remote needs only its arrows, OK and Back. On the clock, any arrow or OK calls
up Customize and the bedside button; with scenes, Left and Right still change the
scene. Everywhere else the arrows move focus to the nearest control that way,
inside whatever panel is open, and OK presses it. Back works as `Esc`.

TVs also get a larger launcher and editor and a thicker focus ring. A TV is known
by its browser's name or by having no pointer; add `?tv` to a link to turn this
on anywhere, or `?tv=0` to turn it off. The browser remembers either.

## Development

Node 22 or later.

```bash
npm install
npm run dev          # http://localhost:4321
npm run verify       # typecheck, unit tests, build, JS budget, time to the clock, smoke, editor, pairing, accounts, screenshot matrix
npx wrangler dev     # the built site with the Worker (pairing, calendars) on http://localhost:8787
```

`npm run dev` serves the site without the Worker: pairing and the Events widget's
calendars need `wrangler dev` (after `npm run build`). Locally, add
`--var ALLOW_PRIVATE:1` to let `/api/ics` fetch calendars on this machine, and
`--var STATS_KEY:<any value>` to open `/stats`. Screens are counted only in the
built site, so `npm run dev` never pings. Add `--var ACCOUNTS:on` to try `/account`: `wrangler dev`
doesn't send email but prints each one, code included, when run with
`--log-level info`.

| Script | What it does |
| --- | --- |
| `npm test` | Unit tests (Vitest): schema, links, time zones, cities, sun, moon, presets, edit operations, undo, contrast, place search, countdowns, calendars, timelines, timers, scenes, weather moods, alarms across simulated nights, planets, moonrise, golden hour, eclipses, text values, Surprise me, old-browser stylesheet fallbacks, counting pings, sampling rates, the stats report, and the sign-in helpers (codes, cookies, sessions, same-origin checks, the Google ID token, PKCE, rate limits), Your calendars' helpers (sealing, Google's events and scopes, merging calendars, a calendar's name), synced designs' rules (checking a sync, the latest change winning, deletions that stay deleted, the most kept), and My screens' small rules (codes as typed, naming a new screen, design links), Plus (Stripe's webhook signatures, matching Stripe's own libraries, and what each event means), and weather through airclock.net (MET symbols and OpenWeather conditions to weather codes, the US and European air indexes, feels like, sunrise and sunset, the forecast in a place's time and units, the comparison with Open-Meteo) and searching the town list (first letters, regions, plain spellings) |
| `npm run size` | Fails when the JS the clock page loads exceeds 48 KB gzipped; lists the lazy chunks and the old-browser runtime. A tripwire for code that should load on demand |
| `npm run speed` | Opens seven kinds of page fresh with the processor slowed 6×, and fails when one takes over 2 s to show the time |
| `npm run smoke` | The start screen, keyboard shortcuts, quick params, the editor's presets, `#d=` links, weather, offline, the gallery, the reference and help; and inside a store app: `?app=` remembered and forgotten, the TV interface for TV apps, no fullscreen or Support link, Keep this screen on asking the app, Help's setup for the TV, and the app's Back closing help and the editor, then letting the app leave |
| `npm run editor` | Builds World clocks from the default clock with mouse and keyboard, then with taps on a phone, and checks undo, drag, arrow keys, wheel resize, contrast fix, share and save; then a free layout: switching to it in place, drag, edge resize, keys, line up, a new widget in a free spot, undo, and back to Auto. `SHOTS=1` also writes `screens/editor/*.png` |
| `npm run pair` | Starts the Worker locally (`wrangler dev`) and checks pairing with two browsers (a screen and a phone, both ways, through a reload, wrong codes, stop pairing and the old code no longer working), a screen asking over plain HTTP getting a phone's design and changes, `/api/ics`, and the Events widget added in the editor with a calendar served locally, also offline after a reload; then counting: what an open screen sends and an hour later, refused pings, Global Privacy Control and the privacy switch, and the stats page with a wrong key and the right one; and that accounts stay off without `ACCOUNTS`, and the editor doesn't offer Your calendars |
| `npm run accounts` | Starts the Worker locally with accounts on, a stand-in for Google and Chromium's virtual passkey, and walks `/account`: a code by email (read from what `wrangler dev` prints), a wrong code, adding a passkey and signing in with it, adding Google and signing in with it, a second Google account joining by email, one Google account refused for two accounts, deleting an account, removing a passkey (and the device being told to forget it), Sign out everywhere; then the rules: requests from other origins, made-up sessions, five wrong tries, the hourly limit and a Google reply that wasn't started here; and Your calendars: adding an address (and refusing a page that isn't a calendar), connecting Google Calendar (and refused without the calendar permission), choosing calendars, one list of events with an expired token renewed, an Events widget set to Your calendars in the editor (and the same link not signed in), a token Google stopped, disconnecting and deleting (each revoking at the stand-in Google); and synced designs with three browsers: nothing sent while signed out, a browser's designs joining the account at sign-in, another browser getting them, a save and a deletion reaching the other browser and staying, signing out, Sign out everywhere, deleting the account (the browser keeps its copy), and syncs refused for another account or too big; and My screens: a phone with just the code (not offered My screens), a signed-in phone adding the screen and editing it through the account, the phone with just the code let go and new ones turned away, the screen's key kept through a reload, sockets without the key, with a wrong one or from another account refused, naming, adding by code (and a code no screen uses), one design sent to two screens, a closed screen shown off and still editable, taking screens out (one off, which stops pairing when it next opens, and one on, at once) and deleting an account letting its screens go; and Plus, with a stand-in for Stripe: without it, synced designs, My screens and Your calendars refused and offered; Get Plus through checkout and back, with Managed Payments, the Price by its lookup key and the account in the session; Plus on another browser; buying twice refused; another account's checkout and a cancelled one giving nothing; webhooks unsigned, wrongly signed, old, from the Support link or live mode ignored; a signed one giving Plus, once however often it comes; a partial refund and a won dispute keeping it, a full refund and a lost dispute ending it; and `PLUS_EMAILS`. `SHOTS=1` also writes `screens/account-*.png` |
| `npm run weather` | Starts the Worker locally with stand-ins for MET Norway, OpenWeather and Open-Meteo, and checks `/api/weather`: the shape screens read, places rounded before any source sees them, MET told who is asking, now from OpenWeather and from MET without it, Fahrenheit, a nearby screen sharing the cached answers, no forecast without MET, bad requests, air quality on both scales; the hourly comparison (fired by hand) with each call counted, and the stats page showing it; and a screen reading Open-Meteo until the switch and ours once a device is switched |
| `npm run screens` | Every preset at six viewports (phone, phone landscape, tablet, Pi 800×480, TV, ultrawide) with a fixed time and mocked weather; checks for console errors, widgets off screen or overlapping, and a center that fills too little. Writes `screens/*.png`, contact sheets and `report.json` |
| `npm run icons` | Renders the app icons and the favicon from the mark, the sky dial (`scripts/brand.mjs`), and the Android app's launcher icons (square, adaptive layers, and a one-color layer for themed icons) |
| `npm run card` | Draws the social card (`public/card.png`) from a preset on the built site |
| `npm run store` | Draws every picture the app stores ask for, at each store's sizes, into `screens/store/<store>/`: icons, TV banners, posters and splash screens from the mark (`scripts/brand.mjs`), and screenshots of eight looks at 10:08 on phones, tablets and TVs; `screens/store/index.html` shows them all with their sizes. Where each goes, and the listing text, is in `docs/store.md`. The small TV banner also becomes the Android app's launcher banner |
| `npm run cities` | Regenerates the bundled city list (`src/editor/world-cities.ts`) from Natural Earth data |
| `node scripts/places.mjs` | Regenerates the town list for place search (`public/places/*.json`) from GeoNames' towns of 5,000 people or more |
| `node scripts/space-data.mjs` | Regenerates the packed stars, constellations, coastlines and city lights (`src/lib/space/*-data.ts`) from d3-celestial and Natural Earth |

### The Android app

`android/` is one Kotlin app for phones, tablets, Google TV, Android TV and Fire
TV, sold on Google Play, the Amazon Appstore and the Galaxy Store. It shows
airclock.net in a WebView; everything else is the page. How to build, test,
install on a TV and release it: [`android/README.md`](android/README.md). The
Android workflow (`.github/workflows/android.yml`) runs its tests, lint and
builds, then the app around this checkout's page on an emulator, and keeps the
debug build to install.

### Layout of the code

```
src/lib/schema.ts        every option, declared once: validation, defaults, minify
src/lib/schema-more.ts   the widgets that load on demand: countdown, timer, text,
                         calendar, timeline, sky tonight, solar system, moon, day and
                         night, events
src/lib/scenes.ts        scenes: validation, minify, and which one applies now (lazy)
src/lib/layout.ts        free layout: slots as boxes, measured rectangles to cells,
                         where a new widget goes, alignment and guides
src/lib/codec.ts         reading links: #d= and whether quick params are present
src/lib/quick.ts         quick params, both ways (lazy)
src/lib/link.ts          writing links: the shortest form that rebuilds a design (lazy)
src/lib/presets.ts       the default design and the presets
src/lib/cities.ts        cities you can type, with zones and coordinates
src/lib/time.ts          zone arithmetic, labels, codes, date formats
src/lib/sun.ts           solar elevation for the day/night marker and sun theme
src/lib/sky.ts           sky colors by the sun's elevation
src/lib/moon.ts          the moon's phase and its lit shape
src/lib/days.ts          wall time in a zone, durations, month grids, timeline blocks
src/lib/astro.ts         the moon's and planets' positions, rising and setting,
                         golden hour, meteor showers and eclipses
src/lib/space/           stars and constellations (sky.ts), the night sky, the orrery,
                         the moon's face, the Earth by day and night, Mars and sidereal
                         time, and the packed data they draw from (all lazy)
src/lib/ambience.ts      the weather on screen: a mood from a forecast or a choice
src/lib/placeholders.ts  live values in text: {greeting}, {sunset} and the rest
src/lib/photos.ts        photos kept on this device (IndexedDB)
src/lib/alarms.ts        alarms, snooze and sunrise, as pure functions of the time
src/lib/noise.ts         sleep sounds and alarm sounds, synthesized with Web Audio
src/lib/slowly.ts        steps slow CSS animations at a few frames a second
src/lib/timer.ts         timer, Pomodoro and stopwatch state, kept across reloads
src/lib/chime.ts         the bell, synthesized with Web Audio
src/lib/quotes.ts        the bundled quotes
src/lib/glyphs.ts        7-segment, dot-matrix, word-clock and binary shapes
src/lib/tell.ts          the arithmetic of the picture faces, each with a reader
src/lib/tell-math.ts     the same for the mathematics faces: sums, Fibonacci, numerals, decimal time
src/lib/tell-shape.ts    and for the shape faces: polygon and petals, candle, sand, serpent
src/lib/tell-sun.ts      and for those that follow the sun: the sundial and the old hours
src/lib/tell-physics.ts  and for the physics faces: ball clock rails, sand, the gear train, sunlight on the wall
src/lib/schema-faces.ts  their options, joined to the clock's when needed (lazy)
src/lib/fonts.json       the 25 self-hosted fonts (npm run fonts writes fonts.css)
src/lib/docs.ts          one line of help per option, for the editor and /reference
src/lib/ticker.svelte.ts the shared clock, and a once-a-minute one for previews
src/lib/sizes.ts         one ResizeObserver for everything that measures itself
src/lib/spatial.ts       arrow keys for TV remotes: focus moves to the nearest control
src/lib/weather.svelte.ts weather feeds, shared per place, cached offline; from
                         Open-Meteo, or airclock.net once weather-source.ts says
src/lib/awake.ts         Keep this screen on: the wake lock, also held by kiosk mode
src/lib/kiosk.ts         kiosk mode: cursor hiding, fullscreen gestures
src/lib/keys.ts          the one-letter shortcuts that change the design (lazy)
src/lib/updates.ts       the offline cache and reloading for new deploys (lazy)
src/lib/pair.ts          pairing: codes, and a WebSocket that reconnects, as the
                         screen (with its key), a phone or the owner (lazy)
src/lib/ics.ts           reading iCalendar files: zones, repeats, exceptions (lazy)
src/lib/events.ts        the Events widget's calendar: fetch, cache, sample (lazy)
src/lib/edit.ts          editor operations, undo history, contrast
src/lib/saved.ts         designs saved in this browser (saved-store.ts keeps them,
                         sync.ts keeps them in step with an account)
src/components/          App, Stage (nine slots), Free (the grid, lazy), Fit
                         (auto-sizing), widgets,
                         Backdrop, Thumb (a live preview at any size), Gallery,
                         Launcher, Start (the first visit), Help, SceneSwitch,
                         Care (dimming, sleep, shift, chime); every face but
                         plain digits loads on demand
src/components/ambient/  weather, generative backgrounds (WebGL) and the photo frame
src/components/night/    the bedside mode: alarms, sunrise, sleep sounds, its sheet
src/components/pair/     pairing, both ends: the screen's sheet and the phone's bar
                         (Add to My screens, and editing one through the account)
src/components/screens/  My screens (/screens): on or off, names, sending designs
src/editor/              the editor (lazy): panel, overlays (slots, and the grid for
                         free layouts), controls, place search, Surprise me
src/pages/               the clock, the gallery (presets), every option (reference),
                         typing a pairing code (pair), privacy, stats (private),
                         account, My screens and the not-found page;
                         src/layouts/Doc.astro frames all but the clock
worker/                  the Cloudflare Worker for /api/*: pairing rooms (room.ts, a
                         Durable Object; codes.ts has the small rules), the calendar fetcher, counting open screens
                         (stats.ts: checking pings, sampling, the stats report),
                         accounts (accounts.ts, with auth.ts's helpers) and your
                         calendars (calendars.ts; google.ts and gcal.ts for Google
                         Calendar, feeds.ts for fetching .ics files, seal.ts for
                         sealing addresses and tokens), synced designs
                         (designs.ts, with design-sync.ts's rules), My screens
                         (screens.ts), buying Plus (plus.ts, with plus-shape.ts
                         checking Stripe's webhooks) and weather (weather.ts, with weather-shape.ts
                         turning MET and OpenWeather into one shape, and
                         weather-compare.ts for the hourly comparison)
src/legacy/              old browsers: the loader in the page's head, the runtime it
                         loads, and the build step that adds stylesheet fallbacks
```

Weather comes from [Open-Meteo](https://open-meteo.com) and needs no key.
Place search uses towns from [GeoNames](https://www.geonames.org) (CC BY 4.0).

Star positions, magnitudes, colors and constellation figures come from
[d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD 3-Clause,
© 2015 Olaf Frohn). Coastlines and city locations come from
[Natural Earth](https://www.naturalearthdata.com) (public domain).
