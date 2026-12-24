# Air Clock in the app stores

What every store listing says and is answered, in one place, so the listings
agree with each other and with the site. The pictures come from `npm run store`
(see the README); this page says where each one goes.

## The essentials

| | |
| --- | --- |
| Name | **Air Clock: Ambient Clock** (24 characters; the stores allow 30) |
| Subtitle (App Store, 30) | The clock for any screen |
| Price | $2.99, once. Everything included: no in-app purchases, subscriptions or ads |
| Free trial | airclock.net, the whole clock in a browser |
| Developer contact | hello@airclock.net |
| Website | https://airclock.net |
| Privacy policy | https://airclock.net/privacy |
| Content rating | Everyone / 4+: no violence, no user content shared between people, no purchases, no ads, no chat |
| Ads | None |
| In-app purchases | None |
| Account needed | No |

## Categories

| Store | Primary | Secondary |
| --- | --- | --- |
| Google Play (phones, tablets, Google TV) | Tools | n/a |
| Amazon Appstore (Fire TV, Fire tablets) | Utilities | Lifestyle |
| Samsung (Tizen TVs) | Lifestyle | |
| LG Content Store (webOS TVs) | Life | |
| App Store (iPhone, iPad) | Utilities | Lifestyle |
| Roku Channel Store | Lifestyle | |

## Short description (Google Play, 80 characters)

> A beautiful clock for any screen, with 57 looks and every part yours to change.

## Promotional text (App Store, 170 characters)

> Turn a spare phone, tablet or TV into a clock worth looking at: 57 looks, from a calm nightstand to a total eclipse, and every detail yours to change.

## Full description

Use for Google Play, Amazon, Samsung, LG and the App Store (all allow 4,000
characters; this is about 1,700).

> Air Clock turns any screen into a clock worth looking at: the TV in the living
> room, an old tablet on the kitchen counter, the phone on your nightstand.
>
> **57 looks to start from.** A big, calm clock for the desk. A nightstand clock
> that dims at night. A total eclipse, the solar system, the Earth from orbit, a
> sky that follows the real sun. Flip clocks, railway clocks, word clocks. Clocks
> that tell the time in sand, falling balls, a burning candle or an equation.
>
> **Every part is yours to change.** Pick a face, a font, colors and a
> background, then add what you want around the time: weather and the forecast,
> clocks in other cities, your calendar, a countdown, a timer, the moon's phase,
> the planets up tonight. Move things where you like them, or lay out the screen
> freely on a grid. Undo is always there.
>
> **Made for screens that stay on.** Keep the screen awake, dim it on a schedule,
> switch looks by time of day, and shift the picture slowly so it never burns in.
>
> **A bedside clock.** Alarms with a sunrise that brightens the screen, a sound
> that rises gently, and sleep sounds (rain, waves, wind, fire) with a timer.
> Alarms ring while Air Clock is open on the screen.
>
> **Set up a TV from your phone.** Scan the code on the TV and change it from
> your phone; every change shows on the TV at once.
>
> **Private by design.** No account, no ads, no tracking. Your designs live on
> your device. Air Clock counts how many screens are open, with no IDs, and
> you can turn even that off.
>
> **Try it first, free.** The whole clock runs at airclock.net in any browser.
> The app is the same clock, made for this screen, for one price, with nothing
> more to buy.

Keep the description true to the apps as they are: the TV apps can't become the
TV's own screen saver on Google TV or Fire TV (see the plan), so don't say they can.
The Roku listing describes the Roku app's own looks, once it has them.

## Keywords (App Store, 100 characters)

> clock,desk clock,nightstand,bedside,alarm,flip clock,world clock,ambient,screensaver,weather,tv

## Screenshots and pictures

Run `npm run build && npm run store`; everything lands in `screens/store/`.

| Store | Pictures | Where it goes |
| --- | --- | --- |
| Google Play | `icon-512.png` | App icon |
| | `feature-1024x500.jpg` | Feature graphic |
| | `tv-banner-1280x720.png` | Android TV banner in the listing |
| | `tv-banner-320x180.png` | The TV launcher banner, in the app itself (`android:banner`) |
| | `phone-1…6.png` (1080×1920) | Phone screenshots |
| | `tablet-1…6.png` (2560×1600) | 7- and 10-inch tablet screenshots |
| | `tv-1…8.jpg` (1920×1080) | Android TV screenshots |
| Amazon | `icon-512.png`, `icon-114.png` | Large and small icons |
| | `firetv-icon-1280x720.png` | Fire TV app icon (no transparency) |
| | `background-1920x1080.jpg` | Fire TV background |
| | `tv-1…8.jpg` | Screenshots |
| Samsung | `icon-512x423.png` | App icon |
| | `icon-1920x1080.png` | Large icon |
| | `tv-1…4.jpg` | Screenshots (JPG, each under 500 KB) |
| LG | `icon-400.png` | Store icon |
| | `icon-80.png`, `icon-130.png` | Package icons (`icon`, `largeIcon` in appinfo.json) |
| | `splash-1920x1080.png` | Splash screen |
| | `tv-1…6.jpg` | Screenshots |
| App Store | `icon-1024.png` | App icon (opaque) |
| | `iphone-6.9-1…6.png` (1320×2868) | 6.9-inch iPhone screenshots |
| | `ipad-13-1…6.png` (2752×2064) | 13-inch iPad screenshots |
| Roku | `poster-fhd-540x405.png`, `poster-hd-290x218.png` | Channel posters (`mm_icon_focus_fhd`, `mm_icon_focus_hd`) |
| | `splash-fhd-1920x1080.jpg`, `splash-hd-1280x720.jpg` | Splash screens |
| | (from the Roku app) | Screenshots: taken from the Roku app itself, once it exists |

## Privacy answers

The forms change; check each answer against the form when submitting. These
are the facts to answer from, matching the privacy page.

**What leaves the device, and where it goes:**

| What | To | Why | Kept? |
| --- | --- | --- | --- |
| The kind of screen, its starting look, hours open, older-browser flag, which app, and the country (from the connection) | airclock.net | Counting open screens | Only as hourly totals with no IDs, for 400 days. The connection's address isn't kept. Can be turned off on the privacy page |
| The place chosen for weather, or the device's location if allowed | Open-Meteo (weather) | The forecast | Not by Air Clock |
| The first letters typed in place search | airclock.net | Finding the place | No |
| A calendar's address | airclock.net, passed on to that calendar | Showing its events | No |
| The paired screen's design | airclock.net | Editing a screen from a phone | The latest design, deleted 30 days after last use |

**Google Play data safety (draft):**
- Data shared with third parties: approximate or precise location, only if the
  person turns on weather for this device's location; sent to Open-Meteo for
  the forecast, processed ephemerally, optional.
- Data collected: app activity (which look, hours open) and device type, for
  analytics, not linked to a person, no identifiers; optional (the switch on
  the privacy page).
- Encrypted in transit: yes. Deletion: nothing is kept per person, so there is
  nothing to delete.

**App Store privacy label (draft):** Data Not Linked to You: Usage Data
(product interaction: which look and how long a screen is open), for
Analytics. Location sent to Open-Meteo only to answer a forecast request isn't
"collected" in Apple's sense (not kept beyond the request). No tracking.

**Amazon, Samsung, LG:** answer the same way: no personal data collected, no
ads, anonymous usage counts, location only for the weather when allowed.

## Before the first listing

- The developer accounts and their identity checks (see the plan's "Needed
  from you").
- Google Play: a new personal account needs 12 testers opted in for 14 days
  before the app can go to production.
- Each store's content-rating questionnaire (IARC for Google, Amazon and
  Samsung); the answers above give Everyone.
