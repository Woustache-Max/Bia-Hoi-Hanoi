# Bác Hơi — Changelog

A running log of notable changes to the Bác Hơi app. Newest first.
Format: date → Added / Changed / Fixed / Ops.
Outstanding work is in the "Planned / Outstanding" section below and, with priorities, in `PROGRESS-CHECKLIST.md`.

**Versioning rule:** bump `APP_VERSION` in `app.js` for every release, together with the `sw.js` cache (`SHELL_CACHE`): patch (0.27.**x**) for fixes and tweaks, minor (0.**x**.0) for new features. When a batch of work spans several commits, bump once, in the batch's last commit. Promote to **1.0.0** at the public launch. Each entry below notes its service worker cache version.

---

## v0.50.2 (2026-12-27, cache v163)

**Fixed**
- **Spaces in the Search box on the map.** On a computer with the side panel hidden, the spacebar did nothing at the end of the text in the map's Search box (since v0.50.0), so "bia hoi" couldn't be typed normally. Spaces now stay where they're typed, and the map's box and the panel's box always hold exactly the same text. Only the search itself ignores spaces at the ends. Other text boxes were checked and didn't have this problem.

## v0.50.1 (2026-12-27, cache v162)

**Fixed**
- **A place picked on the map can be cleared there.** On a computer with the side panel hidden, picking one of "Places on the map" emptied the Search box and left the place's pin on the map, and the only x that removed it was in the hidden panel. The box now keeps showing the place's name, with an x that removes the pin and the name; the map stays where it is. Escape in the box does the same. Clicking into the box selects the name, so typing replaces it, and the box and the panel's "Nearest to" line always agree. On phones and tablets the pin already goes when the Search sheet closes.
- **Bars that aren't on Bác Hơi no longer look like ours.** Place search on the map and in the phone Search tab now lists bars, pubs, beer gardens, restaurants and cafes from OpenStreetMap under their own heading, "Not on Bác Hơi yet", with "Add it". Streets, areas and landmarks stay under "Places on the map". Any that may already be on Bác Hơi are left out. Picking one moves the map there and shows its pin with a small card; "Add it" opens Add a spot with the pin, name and address filled in, the same way a Google Maps link does.

## v0.50.0 (2026-12-27, cache v161)

**Added**
- **Search and Near me on the map.** On a computer, with the side panel hidden, a Search box and a Near me button now sit at the top left of the map, next to the zoom buttons. Before, there was no sign of either until the panel came back. They go when the panel is shown, where the same two are at the top. Phones and tablets are unchanged.
- Search drops down up to 5 spots (the same matches, in the same order, as the panel's list), up to 3 places, then "Open the full list". A spot opens the panel on it; a place moves the map and the panel stays closed; "Open the full list" opens the panel with the same words searched. The two boxes always hold the same words. A Google Maps link works as it does in the panel, with "Opening the link…", Try again and "Is it one of these?". Arrow keys, Enter and Escape work in the results, and screen readers hear how many were found.
- Near me there turns gold and shows the distance ("Within 1 km"), which can be changed, with an x to turn it off.

**Changed**
- **The menu follows light mode.** In light mode the menu is now the same cream as the list panel, with dark brown text, a deeper gold for the icons and switches, and the Dark mode row as a lighter card. Dark mode looks exactly as before. Switching Dark mode in the menu changes it at once.
- **No more special code at sign-up.** The sign-up form no longer has "Have a special code?". New members start as Newcomer and become Active after 2 reviews, as before. Invite links from friends work as before.

**Fixed**
- On a computer with the side panel hidden, opening a spot from the map, Add a spot or a screen from the menu happened out of sight in the hidden panel. The panel now comes back to show it.

## v0.49.1 (2026-12-27, cache v160)

**Fixed**
- **Android app icon.** The installed app's icon and opening screen no longer cut off the bottom left of "Bác Hơi". Android trims the icon to a circle or other shape; the app now has a separate icon for that, with the whole logo inside the part Android always keeps. The website, the iPhone icon and the logo in the app are unchanged. Phones that already have the app get the new icon through Chrome's app update (on Android, Chrome may offer it as "Review app update" in its menu); nobody needs to reinstall.
- A map link pasted in Search while the spots were loading stayed on "Opening the link…" if they then failed to load. It now shows "We couldn't open that link. Check your connection and try again." with Try again.

**Changed**
- Visits are counted in Cloudflare Web Analytics only on bachoi.app, so local copies and test runs no longer show up there. Visits and table sticker scans on bachoi.app are counted as before, with no added wait.

## v0.49.0 (2026-12-27, cache v159)

**Added**
- **Table sticker addresses.** bachoi.app/s/ and /s/gold/, /s/cream/ and /s/green/ (with or without the last slash) open the app and the map exactly as bachoi.app does, after counting the visit in our cookieless Cloudflare Web Analytics under that address. The moment in between looks like the start of the splash, with no text. If the counter is blocked the app opens at once, and if it's slow it waits 1.5 seconds at most. Capital letters (/S/GOLD) and unknown codes (/s/xyz) open the app too. The address bar ends at bachoi.app, so Back never returns to the sticker address and a shared or bookmarked link isn't counted as a sticker. New visitors still see the welcome card.
- The sticker addresses stay out of Google, and the app never answers them from its cache; offline they open the app.

**Fixed**
- On slow phone data, the end of start-up could replace a spot, a form, Drop a pin or a menu panel someone had just opened with the list, losing what they had typed. Start-up now leaves whatever is open alone (the list catches up when it's closed), and only moves the map, shows an announcement or reopens a saved draft if nothing has been opened.
- A map link pasted in Search while the app was still starting showed the loading list on desktop until start-up ended. It now shows "Opening the link…" straight away on phone and desktop, and on slow data waits for the spots, so a spot already on the map opens rather than being offered as new.

**Changed**
- **Brave on Android** now gets "For the full app, open bachoi.app in Chrome" in Install app and Help, instead of Chrome's steps: Brave only adds a shortcut, not the app, so Bác Hơi never shows in the Share menu. "Android, Brave" is in "Show steps for another phone" too.
- Help, Add a spot from Google Maps: Share to Bác Hơi needs it installed from Chrome, and pasting the link into Search works on any phone or browser.

## v0.48.0 (2026-12-27, cache v158)

**Added**
- **Paste a map link in Search.** A Google Maps link (short or full, or an Apple Maps or OpenStreetMap link) pasted in the Search box now opens the place instead of searching for the link's words. While it opens, the results say "Opening the link…". A spot already on Bác Hơi opens; a new place opens Add a spot with the pin, name and address filled in (or, signed out, the "Add this place to Bác Hơi?" card, kept through signing in). It works when the link comes with the name and address Google Maps shares with it. The box empties once the place opens, and links are never kept in Recent searches. Changing or clearing the box while a link opens drops it.
- The Search placeholder says "Search or paste a map link" on phones and tablets, and "Search or paste a link" in the narrower desktop box. Help mentions it under "Add a spot from Google Maps".

**Changed**
- Search, Share to Bác Hơi, "Where is it?" and Drop a pin now read links with the same code, so the same link gives the same place everywhere. "Where is it?" and Drop a pin now fill in the name and address from a link with a location too (only when those fields are empty), and read a link pasted together with other words.
- **Links with only a name and address** (most links the Google Maps app shares) no longer ask "Is this the place?" with bus stops and bike stations to pick from. Instead, in Search, Share, "Where is it?" and Drop a pin:
  - Search and Share first check whether the place is already on Bác Hơi, comparing names without accents and without general words like "nhà hàng", "quán" or "bia hơi", with the street and area as extra evidence. Possible matches are offered as "Is it one of these?" with "No, it's a new place" underneath; nothing opens on the name alone. A name of only general words is matched on the street and house number.
  - Signed out, the "Add this place to Bác Hơi?" card comes straight after that, and the address is looked up after signing in or joining.
  - When the map has the house number on the right street, the pin goes there straight away.
  - Otherwise the pin goes on the right street in the right area, at the nearest house number on the same side of the street (lane names count: "Ngõ 447" starts at no. 447), with "We found the street, not the exact door. Drag the pin to the right place." The first Confirm or Submit without moving it asks "Is the pin at the door?".
  - Only a street of the same name in more than one area, with nothing in the link to tell them apart, asks "Which street?", showing the area for each.
  - When nothing is found, the message stays the same, and Search and Share also offer "Drop a pin myself", which opens Add a spot with the name and address filled in.
- When a link can't be opened, all of them say "We couldn't open that link. Check your connection and try again." with a **Try again** button, so nobody has to paste twice. A link with no place in it, or one our server turns down, says "We couldn't find a place in that link." instead, without blaming the connection.

## v0.47.1 (2026-12-27, cache v157)

**Changed**
- The app now connects with Supabase's new public key (the publishable key), ahead of Supabase retiring the old keys in early 2027. Nothing changes on screen, and anyone signed in stays signed in. The key is sent only as the API key, never as a sign-in token.

**Ops**
- The nightly page build reads with the new key too, and stops if `app.js` ever holds anything but a publishable key.
- The short Google Maps link reader now checks the app's key itself, and accepts both this version and older installed copies.

## v0.47.0 (2026-12-27, cache v156)

**Added**
- **Getting started is quicker.** The first-visit card now leads with "Create a free account", which opens the sign-up form straight away, with "Look around first" as the quieter choice. The card says plainly that either button confirms you're 18 or older; "I'm under 18" is still there. Shared spot and list links keep the short card.
- **Join free in the top bar.** Signed out, a gold "Join free" button opens sign-up. "Have an account? Sign in" now sits right under the title of the sign-up form.
- **One short card when you need an account.** Signed out, tapping Add, Save, Check in, Rate, a review or a photo shows a single card worded for what you tapped ("Create a free account to save spots"), with Create a free account and Sign in. After signing in, or confirming your email, you're taken back to that spot, and a save you asked for is made. Nothing pops up on a timer.
- **Friends' links.** Arriving from a friend's invite link, the sign-up form says "A friend invited you. You're all set, no code needed."
- **Invite friends.** Share Bác Hơi and Invite a friend are now one menu item, Invite friends, for everyone. Signed in, it opens your invite page: your own invite link with a QR code under it, Share invite link and Copy link, so friends who scan it or join from the link count as your invites. Signed out, it's the share card with the plain link. Help and the invite badges point to it.

**Changed**
- The sign-up form no longer shows an invite code box. A small "Have a special code?" link at the bottom opens it for anyone who has one.
- After signing up, the confirmation card says what happens next, step by step, and to check the spam or junk folder.
- The Save button now shows on spots when you're signed out.
- The menu, signed out, offers Join free and Sign in.
- QR codes have a white border in dark mode so phones can scan them.
- In the Districts view zoomed right out, Hanoi is one circle with its full count, as in the places view, instead of a stack of district pins. Tapping it zooms in to the districts.

## v0.46.1 (2026-12-27, cache v155)

**Added**
- **The Districts button is back.** The layers button returns to the top right of the map. Tap it for the Districts view at any zoom: Hanoi's 12 districts outlined and tinted, a count pin for each (dashed where there are no spots yet), and beyond Hanoi the place circles and the dashed northern provinces. While it's on, the button turns gold and says "Districts". Tap it again for the spots. Your choice is remembered on this phone.
- **District sheet.** In the Districts view, tapping a district or place opens a sheet with its name and number of spots, "See all" (the list for that place, with its spots on the map), and, when you're signed in, "Show me the nearest spot you haven't tried". Places with no spots yet offer "Add the first".

**Changed**
- With the button off, the map works as in v0.44.0: province and place circles when zoomed out, spots when zoomed in.
- The places tip card now leaves room for the layers button.

**Fixed**
- Circles and pins that overlap on the zoomed-out map now shrink properly after zooming, instead of sometimes staying on top of each other.

## v0.46.0 (2026-12-25, cache v154)

**Added**
- **Menu photos.** Each spot now has Photos and Menu tabs. In the Menu tab, "Add a menu photo" shows a quick tip (hold the phone straight over the menu, whole page in the frame, no flash glare) before you pick the photo. Menu photos show newest first with the day they were added, and any older than six months say "May be out of date".
- **Move a photo between Photos and Menu.** In the full-screen viewer, whoever added a photo (or an admin) can tap "Move to Menu" or "Move to Photos", with Undo. If the cover photo moves to Menu, the spot picks a new top photo.
- **Menu on spot pages.** Each spot's page has a Menu section with its latest menu photos and dates, linking straight to the Menu tab in Bác Hơi.

**Changed**
- Menu photos don't take part in Photo of the Month, and are never a spot's cover.
- Menu photos get the same three sizes as other photos, so they stay light to load.

---

## v0.45.0 (2026-12-25, cache v153)

**Changed**
- **Photos load much faster and use far less data.** Every photo now comes in three sizes: a small one (about 400px) for lists, map cards, the photo strip and spot pages; a middle one (about 800px) for the big photo at the top of a spot and the cover on its page; and the full one, which only loads when you open a photo full screen. A typical visit now downloads about 0.7 MB of photos instead of about 17 MB, and a spot page about 0.1 MB instead of 2.7 MB.
- The full-screen viewer opens at once with the photo you tapped, then sharpens when the full one arrives.
- Photos and profile pictures are now kept in your phone's cache for a year, so they don't download again.

**Ops**
- Existing photos got their small and middle sizes, and 44 very large older photos and profile pictures were shrunk to the app's usual size (60 MB of photos down to about 15 MB in all). Links didn't change.
- Deleting a photo, or an account, removes every size.
- Automated tests and screenshots never download real photos.

---

## v0.44.3 (2026-12-25, cache v152)

**Added**
- **"Opened in Zalo?" banner.** Opened inside Zalo, Facebook, Messenger, Instagram or TikTok's built-in browser, a small banner just below the top bar suggests Chrome (Safari on iPhone) for the full app. On Android, "Open in Chrome" opens it straight in Chrome; on iPhone (or if Chrome doesn't open) it copies the link and shows that app's steps. Once closed with ×, it doesn't come back on that device. Never shown in a normal browser or the installed app.
- **"Drag me to the door".** When a Google Maps link or address search only finds the area, the pin bounces once and a label over it says "Drag me to the door" until the pin is moved. The bounce follows the Animations setting.

**Changed**
- TikTok's built-in browser is now recognised by the install steps too, with its own "Open in browser" step.

---

## v0.44.2 (2026-12-24, cache v151)

**Changed**
- **Clearer badge descriptions.** Seven badges now say exactly what earns them: Part of the Family ("Finished all 7 welcome steps."), Pioneer, Plastic Stool Regular, Bia Crawl (one night is 6am to 6am, Hanoi time), Bác Hơi Legend, Hall of Fame (which also shows for title holders) and Completionist (which details count).
- **Part of the Family steps** now say what they check: "Open a spot from the map or Near me" and "Share your invite link" (your friend doesn't need to join).

---

## v0.44.1 (2026-12-24, cache v150)

**Added**
- **What a badge is for.** Tap any badge, on your own profile or someone else's, for a card with the badge, what it's for and when it was earned. On your own profile, a badge you haven't got shows how far along you are ("24 of 100 done · 76 to go"), and Part of the Family shows the steps still to do.
- **Badge tooltips on desktop.** Hover over a badge, or reach it with the keyboard, to see its name, what it's for and the date.
- **See how** on the Badge unlocked pop-up opens the badge's card.

**Changed**
- Badges are dated from now on. Ones earned before this release just say "Earned".

---

## v0.44.0 (2026-12-24, cache v149)

**Added**
- **Places on the map.** Zoomed out, the map shows places instead of single pins: a gold circle with the number of spots in each province, then, a little closer, in each place (Hanoi's areas, Cát Bà, Cao Bằng city). Northern provinces with no spots yet show as dashed "+" circles. Tap a circle to zoom in, or a dashed one to add the first spot. From street level the spots show as before. Over Hanoi, its 12 old districts are outlined, tinted where you've been. A small card explains it all; its × hides it for good.
- **Place pages.** Every province and place with spots has its own page, e.g. bachoi.app/place/hai-phong/cat-ba/, with a breadcrumb (Bia hơi map › Northern Vietnam › Hải Phòng › Cát Bà). Spot pages show the same breadcrumb and "More bia hơi in <place>". All spots (/spots/) is grouped by province and place.
- **A passport for everywhere.** Your passport keeps Hanoi's 12 areas and adds a stamp for every other place you've been. The stamp moment now says "New place!" anywhere in Vietnam.

**Changed**
- The Districts view and the layers button are folded into the places view: one map, not two.
- The old area pages (bachoi.app/area/…) send you to their new place pages; "Outside Hanoi" goes to All spots.
- "Show all of Hanoi" under the list is now "See all places".
- "District suggestions" in Settings is now "Area suggestions".

---

## v0.43.0 (2026-12-24, cache v148)

**Added**
- **Places across Vietnam.** Every spot now sits in a province and, usually, a place in it: Hanoi › Tây Hồ, Hải Phòng › Cát Bà, Cao Bằng › Cao Bằng city. Hanoi keeps its 12 old district names and Outer Hanoi. "Outside Hanoi" is gone: spots show their place instead.
- **Where?** A chip at the top of every list (spots, Search, Saved and Latest) shows where you're looking: Everywhere, Hanoi, "Tây Hồ, Hanoi" or "Cát Bà, Hải Phòng". Tap it for the Where? picker: search a place without accents ("cat ba" finds Cát Bà), Near me, Everywhere, every province with bia hơi and its places with their counts, and the northern provinces still waiting for their first spot, each with "Add the first". The map moves to the spots you pick. A place with no spots says "No spots in … yet. Add the first."
- **Place in Add a spot and Edit spot.** It fills itself from the pin ("Cát Bà · Hải Phòng", "Tây Hồ · Hanoi"). Change lists the province's places, nearest first, or takes a new name. New names are checked by an admin before they show; until then the spot shows its province.
- **Admin: New places.** Approve, rename, merge into a place that already exists, or reject.

**Changed**
- The Area dropdown in Filters is replaced by the Where chip.
- The spot page shows "Place" instead of "Area".
- The page description now says spots across Vietnam.

---

## v0.42.3 (2026-12-23, cache v147)

**Added**
- **Swipe down to close.** On a phone, drag a sheet down by its top, or from anywhere in it once it's scrolled to the top: it follows your finger and closes when you let go past about a third of the way, or with a quick flick. A short drag springs back. A full spot drops to its small view first, then closes. Add a spot only closes from its top bar or heading, never from inside the form, so filling it in can't close it. It does exactly what the close button does, so Back works as before.
- **Swipe right to close the menu.** The app slides back with your finger. A swipe down in the menu just scrolls it.

**Fixed**
- **No more reloading the app by accident.** While anything is open over the map (the menu, a spot, a list, a panel, a pop-up, Drop a pin or Nearby), pulling down no longer refreshes the page. On the bare map it works as before.

**Changed**
- **Spot pages:** "Open in the map" is now a bar under the map, so it never covers a pin. The whole map is still a link.

---

## v0.42.2 (2026-12-23, cache v146)

**Fixed**
- **Icons on the spot, area and guide pages** were drawn wrong: the glass showed as a gold block under the foam, on the map pins and next to the rating. They now look exactly as in the app.
- **The pins on a spot page's map are now the app's own map pins**, the same in every detail. Closed spots keep the grey pin, and an unverified spot looks as it does in the app.

**Changed**
- **Darker pins in dark mode**, in the app and on the spot pages: the pin is now the dark card colour with its gold ring, and the glass keeps its gold beer with a softer cream foam, so it no longer glares on the dark map. A selected pin is a touch brighter. Light mode is unchanged.

---

## v0.42.1 (2026-12-23, cache v145)

**Added**
- **A map on every spot page.** A Where card right after the quick facts shows the spot on a small map, with the spots nearby as smaller pins, then the address and Get directions. It uses the same map as the app, in light and dark. Tapping the map opens the spot in Bác Hơi. The map never catches the page while you scroll, and it only loads when you get close to it. If it can't load, a See it on the map button takes its place.

**Changed**
- The Where card further down the spot page is gone: the new one replaces it.

---

## v0.42.0 (2026-12-23, cache v144)

**Added**
- **Every spot has its own page** at bachoi.app/spot/<name>/, so people can find spots on Google: the cover photo, rating, Directions, Open in Bác Hơi and Share, price, hours, last check-in, the About text, photos, the five ratings (a category nobody has rated yet says so) and the newest reviews, opening hours, who added and named it, and three spots nearby. A spot that has closed for good keeps its page, with a "Closed for good" banner and open spots nearby. Open now and today's hours are worked out when you read the page, in Hanoi time. Light and dark, and phone-first.
- **A page for every area** (like bachoi.app/area/tay-ho/), **all spots by area** at bachoi.app/spots/, and two guides: **What is bia hơi?** and **How to order bia hơi**.
- The pages are rebuilt every night from what's on the map, and the sitemap lists them all for search engines.
- Links to All spots and the guides at the foot of the menu.

**Changed**
- **Share on a spot** now shares the spot's own page (bachoi.app/spot/<name>/). Old ?spot= links keep working, and a spot added since the last nightly build shares its ?spot= link until its page exists.
- bachoi.app/?area=tay-ho opens the map on that area.

---

## v0.41.0 (2026-12-23, cache v143)

**Added**
- **Dark mode at the top of the menu:** a full-width switch right under your picture (or Sign in), above every section. It changes the theme straight away and shows a moon when on, a sun when off.
- **Menu sections fold open and shut:** tap You, Explore, Bác Hơi or Settings to open or close it. A closed section shows how many items it holds. You and Explore start open, Bác Hơi and Settings closed, and the app remembers your choice on this device. Closed items are skipped by Tab, and the chevron turns with a short animation (none when animations are off).
- A red dot on a closed section's heading when something inside is new: unread notifications (You), or a spot added to Lost spots since you last looked (Explore).

**Changed**
- **Shorter Settings:** Appearance (one screen with Animations and Layout), District suggestions, Privacy & account (one screen with Blocked people and Delete account) and Sign out. Back from Blocked people or Delete account returns to Privacy & account.
- For admins, Admin panel sits at the top of the menu, under Dark mode, instead of inside Settings.
- Notifications in the menu says "2 new" instead of a bare number.
- Help, the Privacy Policy, the Terms and the delete-account page now say Settings → Privacy & account → Delete account.

---

## v0.40.3 (2026-12-23, cache v142)

**Fixed**
- **Google Maps links without coordinates:** links shared from the Google Maps app often open to a place page that names the place but has no coordinates, and those used to fail. Now the app splits the link into the name and the address, fills in the name, and searches the address (then shorter versions of it: without the postcode, then just the ward and district). It shows "Is this the place?" with what it found; picking one drops the pin there with "Found the area. Drag the pin to the exact spot." This works in the Drop a pin search box, in "Where is it?" on the form, and with Share to Bác Hơi.
- Share to Bác Hơi: when the pin comes from an address search, a spot with the same name nearby opens instead of a new one being started.

---

## v0.40.2 (2026-12-22, cache v141)

**Added**
- **Search on Drop a pin:** on phones, Add a spot now opens with a search box at the top, "Search an address or place". Suggestions appear as you type (from 3 letters, accents optional, like "trinh cong son"): up to 6, nearest to the map first, each with its name, a short address and an icon for a place, street or area. Picking one moves the map there and drops the pin, and the confirm bar shows the place's name. You can still drag the pin or tap the map. A street gets "Found the street. Drag the pin to the exact spot." Pasting a Google Maps link (short links too) works here as well. Use my location and Cancel stay, and the Vietnam-only rule applies to every pin.
- Drop a pin now says "Search, drag the pin or tap the map, then confirm.", and Help (Adding a spot) mentions the search box.

**Fixed**
- Google Maps short links: if the link can't be opened (a weak connection, say), the app tries once more, and now says it couldn't open the link instead of "Couldn't find a place in that link".
- Bus stops and crossings in search results no longer count as streets.

---

## v0.40.1 (2026-12-22, cache v140)

**Changed**
- **Spots in Vietnam only:** bia hơi is Vietnamese, so a new spot, or a moved pin, must be inside Vietnam. Wherever the pin comes from (dropped, dragged, found by address, a pasted or shared link), a pin outside Vietnam shows "Bác Hơi is for bia hơi in Vietnam, so spots can only be added inside Vietnam." and Confirm location and Save stay off. The country comes from the address lookup; if that lookup fails, a rough box around Vietnam is used instead, so nobody is wrongly blocked.
- Pasted and shared links to places outside Vietnam use the same message.
- The database also refuses a new or moved spot outside Vietnam, and the app shows the same message if it does.
- Help (Adding a spot) now says spots can only be added in Vietnam.
- "Link copied" messages show the app's link icon instead of an emoji.

---

## v0.40.0 (2026-12-22, cache v139)

**Added**
- **Share to Bác Hơi:** on Android, with Bác Hơi installed, open a place in Google Maps, tap Share and pick Bác Hơi. The app opens at that place: the spot if it's already on the map (within about 50 m), or Add a spot with the pin, name and address filled in, ready to drag if it needs adjusting.
  - Reads Google Maps, Apple Maps and OpenStreetMap links, plain coordinates, and degrees/minutes/seconds. Google's short links (maps.app.goo.gl) are opened on our server just to read the location.
  - With no location in the share, it searches the name and address and asks "Is this the place?".
  - Not signed in: you're asked to sign in, and the place is kept for you. A first visit gets the age check first.
- **Short links in "Where is it?":** Add a spot now takes Google Maps short links too, so on iPhone you can copy the link in Google Maps and paste it there.
- Help has a new section, "Add a spot from Google Maps".

**Changed**
- **Dark map:** street names are much easier to read. The dark map is now the Voyager map darkened to the app's warm grey, with cream names on their own layer (house numbers too, so they don't look like pins). Names sit above the districts colours. Light mode is unchanged.
- The map's zoom buttons match dark mode, styled like the layers button.
- Privacy Policy: shared and pasted map links are only read for the location and are not stored.

**Fixed**
- **Readable gold buttons:** text and icons on gold now use dark text everywhere, at least 4.5:1 in light and dark mode. This covers "Use my location" and "Confirm location" on Drop a pin, the role pill, selected Everyone/Following toggles and filter segments, the map popup's View details, the welcome button on hover, the verified tick on photo thumbnails and the no-photo glass in the spot peek.
- District pin numbers are near-black instead of white, readable on all twelve district colours.

---

## v0.39.0 (2026-12-22, cache v138)

**Changed**
- **Installing Bác Hơi:** Install app (in the menu), the install banner and Help now show one set of steps, the ones for the phone and browser you're on, instead of everything at once:
  - iPhone and iPad: up-to-date Safari steps for iOS 26 (the Share button now sits behind ⋯), steps for iOS 18 and earlier, and Chrome on iPhone, with the buttons drawn next to the words.
  - Android: one Install button when the browser offers it; otherwise steps for Chrome or Samsung Internet, and a line for other browsers.
  - Inside Zalo, Facebook, Messenger or Instagram: an "Open Bác Hơi in your browser" card first, with Open in Chrome on Android and Copy link everywhere, plus how to leave that app.
  - On a computer: a QR code that opens bachoi.app on your phone.
  - "Show steps for another phone" lists every case, for helping a friend.
- Once it's installed, the menu item and banner go away, and the first open from the home screen says it's there.

**Fixed**
- The install banner no longer looks squashed on a phone: the line sits above Install and Not now. It shows at most once a week, and stops for good after Not now twice.

---

## v0.38.0 (2026-12-22, cache v137)

**Added**
- **Layout setting:** Settings in the menu now has Layout: Auto, Phone or Desktop, remembered on that device like Animations. Auto gives phones, iPads and other touch tablets the phone layout at any size (full map, tab bar, slide-over menu), and computers with a mouse or trackpad the desktop layout. A screen too narrow for the desktop layout stays on the phone layout and says so.
- **Full-screen map on desktop:** a new button below the layers button hides the side panel, and brings it back. The app remembers your choice.
- **Member pictures:** members without a photo get one of 12 pictures (a bia hơi glass, a plastic stool, a nón lá, peanuts, an ice bucket, dried squid and more), each on its own colour. It's chosen from the account, so each member always has the same one, everywhere. Pictures now show on reviews, replies, profiles, the leaderboard, follow suggestions and in Admin. A photo that won't load falls back to the member's picture.

**Changed**
- The header's menu button is now a menu icon (with the red dot for unread notifications), and your picture is at the top of the menu. A round initial could look like a button: an X read as Close.
- On an iPad in landscape, the list, search and spot sheets are a readable width, centred, instead of stretching across the screen.

**Fixed**
- The search bar, filters and "Showing" line appear only with the spot list. They no longer show on profiles, Quests, Latest or the leaderboard, and Clear only clears the search instead of swapping the open panel for the list.
- Back after closing something with its own button: closing a pop-up, the menu or the sheet with X, Close, Cancel, the handle or a tap outside now removes its step from the Back history, so the next Back always does something.
- The Help & FAQ, About and Blocked people icons in the menu show their "?", "i" and slash again instead of plain gold circles.

---

## v0.37.0 (2026-12-22, cache v136)

**Added**
- **Block a member:** tap ⋯ on someone's profile, review or reply and choose Block. Their reviews, replies and photos disappear for you everywhere, and they can't reply to, vote on or like your posts, or follow you (and you can't do those to theirs). Any follow between you ends. They aren't told. Their ratings still count in spot scores, and spots they added stay on the map, shown as added by "A member". Report and Block are separate items in the ⋯ menu.
- **Blocked people** in the menu's Settings lists everyone you've blocked, each with Unblock.
- **Delete account** in the menu's Settings: a screen that says what goes and what stays, then deletes your account at once after you type DELETE (or XÓA) and enter your password again. Your profile, photos, lists, saved spots, check-ins, follows, badges and notifications are deleted. Your reviews, ratings and replies stay, shown as by "A former member", so spot scores don't change, unless you tick "Also delete my reviews". Spots you added stay on the map.
- **Public pages:** bachoi.app/terms/ and bachoi.app/privacy/ (English, with Vietnamese below), and bachoi.app/delete-account/, which explains deleting an account and opens the app on the delete screen after sign-in. Terms and Privacy are in the sitemap.

**Changed**
- **Terms of Use refreshed:** your account, what happens to your posts if you delete your account, a clear list of what you can't post (swearing is fine), how Report and Block work, how to ask us to look again at a moderation decision, and that the table games never ask anyone to drink.
- **Privacy Policy:** how to delete your account, that copies in backups are gone within 90 days, and that blocks are private.
- The Terms and Privacy pop-ups link to the same text as a web page.
- Admin: Remove user now also deletes the person's photo files, and keeps their reviews and replies as "A former member".

---

## v0.36.0 (2026-12-19, cache v135)

**Changed**
- **Games, reworked:** Games in the ☰ menu is now a screen of its own, with a card for each game and a page per game with drawn diagrams. Players win and lose toothpicks, and whoever runs out (or comes last) does a forfeit. Nobody is told to drink anything, so anyone can play, whether they're on beer, trà đá or Coke.
- **Forfeits:** "Who's out? Pick a forfeit" deals one of eight at random. Deal another, or pick one yourself. When you're signed in and at a spot, "Rate it now" opens that spot's review form; "Pick the next spot" opens Random.
- Two items in Một Hai Ba Dô are swapped for new ones.
- Help calls them table games.

**Fixed**
- A panel opened just after the app loads (Games, Lost spots) no longer gets replaced by the spot list when this week's check-in counts arrive.
- Admin: Recalculate all badges now only ever adds badges, and never removes one. A data fix can make a badge look unearned (a deleted spot, cleared opening hours), and nobody loses a badge for that. Badge check still lists badges the rules can't confirm, and changes nothing.

---

## v0.35.0 (2026-12-19, cache v134)

**Added**
- **Districts map:** a new layers button at the top right of the map switches between Spots (the default) and Districts. Districts shows Hanoi's 12 urban districts, each in its own colour, with one pin per district showing how many spots it has. Zoom in to street level and the pins give way to the spots. Districts with no spots yet are dashed, inviting someone to add the first. Counts follow your filters, and the app remembers your choice on that phone.
- **District sheet:** tap a district to see how many spots it has, how many times you've been, how many of its spots you've tried, and the nearest one you haven't (or the newest, if location isn't on). Show me the nearest opens it; See all frames the district's spots. Empty districts offer Add a spot.
- **District passport:** your own profile now shows a stamp for every district you've checked in or reviewed in, with the date of your first visit. Tap a stamp to see that district on the map. Only you can see your passport.
- **New district stamp:** your first check-in or review in a new district stamps it, before any badge popup. With Animations off, it simply appears.
- **Try somewhere new:** regulars who keep going to the same places may see a quiet suggestion in Latest, at most once a month. Not now hides it for a month; Don't suggest this, or the new District suggestions switch in Settings, turns it off.
- A one-time tip points at the layers button on your fourth visit.

**Changed**
- City-Wide and Deep in the Districts now count check-ins as well as reviews, so the map, the passport and the badges agree. Nobody loses either badge; anyone who'd already checked in gets credit the next time they open the app.
- Wrapped's areas explored counts only the 12 urban districts, as the badges do.

---

## v0.34.0 (2026-12-18, cache v133)

**Added**
- **Bottle-cap badges:** every badge is now its own bottle cap. Earned caps are in full colour; badges you're working on fill with beer as you get closer (6 of 10 is 60% full); untouched ones are a grey cap with a padlock. They show in Badges & Quests, your profile, the flair picker, beside names in reviews and on the leaderboard, and in Help. Hall of Fame has a gold-on-black cap, shown only to whoever earns it.
- **Reward moments:** earning a badge flips the cap, fills it with beer and lands it, with confetti. A new Helpful vote or Like fills the icon and pops; Check in fills the glass and stamps a tick; Save fills the bookmark; your first spot fills the pin; marking Hết bia drains the glass. Taking back a vote or a like stays quiet.
- **Bia Crawl,** the first badge you can earn by checking in, also gets the Check in tick stamped onto its cap.
- **Verified:** when someone verifies a spot you added, you see the seal fill once, as the message arrives or the next time you open the app.
- **Your crown:** the Bia Hơi King or Queen can pick the Cap crown or the Crowned glass on their profile. It shows wherever their title does, and goes back to the Cap crown if the title moves on.
- **Monthly awards** show their icon in a small cap: bronze after your first win, silver from 5 and gold (with the columns) at 10.

**Changed**
- Icons are always full now, except Nearby, Helpful, Like, Filters and the Verified seal, which are half full when off and full when on. Unverified spots show the half seal.
- Moments only play when Animations allow it (Off, or Follow system on a phone set to reduce motion, means none); everything still saves.
- Titles show their crown or tap icon instead of an emoji, and the "your spot was verified" message no longer ends in an emoji.

**Fixed**
- Saving a spot from its page no longer sends you back to the list.

**Ops**
- Needs the crown-pick database change, run before this release (done 18 Dec).

---

## v0.33.1 (2026-12-18, cache v132)

**Changed**
- The last emoji and text symbols are now the app's own icons: Help and About, the welcome screen, messages (done, warning and a spinning loading icon), empty states, What's New, Lost spots, Wrapped, invites, lists, the add-a-spot form, reporting, the sign-in screens and the 404 page. Report reasons have their own icons too.
- Password fields have a Show / Hide button.
- The price filter reads "Up to 15,000₫", and Help's install tip names the browser buttons in words.
- Text you share outside the app, badge art, titles and the games are unchanged.

**Fixed**
- The tab bar no longer covers the add-a-spot form on phones.
- The "Drop a pin" banner is readable in dark mode.

---

## v0.33.0 (2026-12-18, cache v131)

**Added**
- **New tab bar:** Latest, Saved, Add, Nearby and Search. Random is now the shuffle button at the top. A dot on Latest shows new activity since you last looked.
- **Search tab:** opens with the keyboard up, quick chips (Open now, Top rated, Under 15k, Filters) and your recent searches. Typing shows spots, then up to 3 places (streets and addresses), or the places first when no spot matches every word you typed; tap a place to move the map there and see the nearest spots.
- **One menu**, from your picture (or ☰) at the top right: the map slides aside to reveal it, grouped as You, Explore, Bác Hơi and Settings. It replaces the logo menu and the account menu. "Install the app" shows when your browser can install it. Dark mode and Animations are there whether or not you're signed in.
- **Near me shows a circle** instead of hiding spots: every spot stays on the map (those further away fade), lists sort by distance, and a "Within 1 km" chip changes the distance (500 m to 5 km) or turns it off. A card shows the closest spot.
- Saving a spot flies it along an arc to the Saved tab.

**Changed**
- Tab icons stay full; the open tab shows by its colour and label. Nearby fills when switched on and drains back to half when switched off.
- The tab bar shrinks to a small pill while you drag the map or scroll a list, comes back a second later, ignores a tap that lands as a drag ends, sits a little higher above the phone's home bar, and stays up over lists.
- Calmer, quicker motion: things arrive in about a quarter of a second and leave faster, menus grow from 95%, and list rows fade in one after another when a list first opens. Animations Off and reduced motion still switch it all off.
- Dark mode is a warm charcoal grey instead of near-black.
- Help and Privacy explain places in Search and the recent searches kept on your device.

---

## v0.32.0 (2026-12-18, cache v130)

**Added**
- **Forgiving search.** Search ignores accents, capitals, hyphens and spaces ("tayho", "tay-ho" and "Tây Hồ" all work), forgives small typos ("flower valey", "hoang kiem"), and looks at nickname, sign name, area, address and vibes. Every word typed must match something, best matches first.
- English place names: west lake, old quarter, beer street, beer corner, truc bach and french quarter. One easy list near the top of `app.js`.
- "No exact match. Closest matches:" when nothing matches every word; "No spots found" with Clear search and "Know it? Add it to the map" when nothing comes close.
- Admin → Spots and Users have a search box using the same matcher.
- **New icon set** from the design kit across the app: tab bar, header, spot page and cards, map pins (the full bia hơi glass), filters and chips, menus, notifications, profile, Badges & Quests titles, leaderboard caps, Admin and empty states. Icons with an on/off state are half full until done and full once done (Verified, Save, Like, Helpful, Check in, the active tab); ratings read as the score, then the glass, on a neutral pill.

**Changed**
- Filters last only while the app is open, so a forgotten filter no longer hides spots on the next visit. The Filters button shows how many are on ("Filters · 2"), a "Showing 24 of 51 spots · Clear filters" line appears while filters or a search narrow the list (it counts every spot listed, including those under "Not enough reviews yet", and stays hidden when nothing is found), and an empty list names the filters that are on.
- Check in reads "Checked in" for 8 hours after you check in at a spot.
- Search runs a moment after you stop typing, so typing stays smooth.
- Help explains the new search; Privacy no longer lists filters among the things your browser remembers.

**Fixed**
- The "newcomer" role pill was unreadable in dark mode.

---

## v0.31.0 (2026-12-17, cache v129)

**Added**
- **Spot nicknames.** A spot can have a nickname (what regulars call it, like Flower Valley Hơi) as well as the name on its sign. The nickname is the title everywhere, with the sign name under it on the spot page and in lists, and "Named by" credits whoever named it. Search finds either name, with or without accents.
- The spot form has "Name on the sign" and an optional Nickname field for the spot's creator and admins, checked as you type.
- **Suggest a nickname:** anyone else can suggest one from the spot page or +1 someone else's. Admins apply or dismiss suggestions in Admin → Reports, and the suggester is thanked with a notification.
- When the address lookup only gives a new 2025 ward, the area is worked out from the pin using Hanoi's old district boundaries.

**Changed**
- Name rules for nicknames and display names: letters (Vietnamese included), numbers, spaces and ' - & . , (display names also _), and no links, email addresses or phone numbers. Existing display names stay as they are until changed. No word filter.
- Admin screens (Overview, Spots, Reports, Activity) show "Sign name (Nickname)", real name first; share text shows "Nickname (Sign name)". The spots CSV has a Nickname column.
- The app's text no longer uses em dashes.
- The invite share text says "Vietnam's bia hơi map".

**Fixed**
- The report dialog shows a spot's name safely.
- Admin → Overview shows who added each unverified spot by display name (linking to their profile), not their account ID.

---

## v0.30.0 (2026-12-17, cache v128)

**Added**
- **"Where is it?" address search** when adding a spot: suggestions as you type (works without accents, limited to Vietnam). Picking one moves the pin and fills in the address and area. Full Google Maps links place the pin too.
- **Hours nudge:** a spot without hours shows "Know them?" with Add hours (creator, admin), Suggest hours (others) or Sign in to suggest (guests). Admins see suggestions in Admin → Reports, grouped by spot, and can Apply or Dismiss them. The suggester gets a thank-you notification.
- A "Different on some days?" note for hours, shown under the hours.

**Changed**
- Looked-up addresses keep their Vietnamese accents and read in the app's style ("Trịnh Công Sơn Street, Tây Hồ"). Outside Hanoi, the city or province is added.
- The full admin backup includes every table an admin can read.
- Privacy and Help explain the address search and hours suggestions.

---

## v0.29.2 (2026-12-16, cache v127)

**Changed**
- **Open now** no longer hides spots without confirmed hours. They come last, under "Hours not confirmed: may be open", each marked "Hours not confirmed". Spots flagged Hết bia or temporarily closed still stay out.
- Picking an area in Filters moves the map to that area's spots, so Outer Hanoi and Outside Hanoi spots (for example in Cao Bằng or on Cát Bà) show on the map and in the list. A saved area filter does the same when the app opens.

---

## v0.29.1 (2026-12-16, cache v126)

**Changed**
- Legit and Trusted Local count only spots verified by someone else. Active members' new spots are still verified when they add them, but that no longer earns these badges.
- Nobody can verify their own spot by hand: the Verify button doesn't show on your own spots, and editing your own spot no longer verifies it.

**Security**
- Only admins can change a spot's status and its other admin-only details. A spot's creator can edit only its normal details.

---

## v0.29.0 (2026-12-16, cache v125)

**Added**
- **Mark closed** in Admin → Reports: closes the spot (it moves to Lost spots with its reviews and photos) and clears its reports in one tap.
- **New badges:** Hơi Hopper (check in at 10 different spots), Bia Crawl (check in at 3 different spots in one night), Curator (a list with 5 or more spots), Keeper of the Candle (report a spot as closed, and an admin confirms it), Hoarder (save 10 spots).
- Help lists every badge.
- Two new areas: **Outer Hanoi** (inside Hanoi, outside the 12 urban areas) and **Outside Hanoi** (other provinces), picked automatically from the pin when adding a spot.
- The password rule ("At least 8 characters.") shows under the password field when signing up or setting a new password.

**Changed**
- A spot creator's own review still shows, but no longer counts toward the spot's score or its place in Top rated.
- Badges: 40 in all. Area Explorer is now City-Wide (6 areas), Area Champion is Deep in the Districts (all 12), Regular is Opinionated (10 reviews), Crowd Favourite is Uncle Approved (20 helpful votes) and Community Pillar is Full Uncle (50). Foodie needs 10 spots. Only Hanoi's 12 urban areas count toward the area badges. Everyone keeps the badges they earned under the old names.
- Retired badges: the Uncle Approved and Full Uncle photo tags (and their checkboxes), Lensman, Streak, Safety Inspector and the 10-area City-Wide. King of Thumbs is gone from the Quests screen.
- The Hall of Fame needs every badge except Keeper of the Candle.
- Delete is now "Delete forever" on Reports, the admin Spots tab and the spot page, with a confirmation that suggests closing instead.
- Sign-up needs 8 characters, the same as a password reset.
- The welcome card reads "Vietnam's bia hơi map, born in Hanoi".
- A spot without hours says "Hours not confirmed".

**Fixed**
- Closing a spot now clears its at-risk flag for good, not only on screen.

---

## v0.28.0 (2026-12-01, cache v124)

**Changed**
- Menus, the filter panel and the photo viewer now grow out of the button that opened them, and shrink back into it when closed.
- The Filters button tells screen readers whether the panel is open.

---

## v0.27.1 (2026-12-01, cache v123)

**Changed**
- Page titles use a colon instead of a dash.
- Search engines may show large image previews, and the site now describes itself (name, address, logo) in structured data.

---

## v0.27.0 (2026-12-01, cache v122)

**Added**
- Empty states (icon, title, a line of help and a button) for Saved spots, a spot with no reviews, Notifications, your profile's Spots added, and searches with no results.

**Changed**
- Notifications name their spot ("found your review of Bia X helpful") and open the spot at that review.
- Badge counts only include the 41 real badges, and every total reads 41.
- The bottom bar says "Nearby" so it stays on one line on small phones.
- Spot rows only put "·" between details that are there.

---

## v0.26.0 (2026-12-01, cache v121)

**Added**
- Skeleton loaders: placeholder rows while the spot list loads, a detail skeleton when opening a spot from a link, and a placeholder in each photo's box until it loads, then a short fade-in.
- Placeholders follow the theme and stay still when animations are off. The old list skeleton, which glared in dark mode, is gone.

---

## v0.25.0 (2026-12-01, cache v120)

**Added**
- Nine new vibes: English-friendly, Great food, Indoor, Outdoor, Air-conditioned, Shaded, Spacious, Sports on TV and Late night.
- **Animations** setting in the account menu: Follow system (default), On or Off. Applies at once and is remembered on the device.

**Changed**
- Seating removed from the app. Spots keep any seating already saved, but it is no longer shown or asked for, and no longer counts towards a "complete" spot.
- The splash always animates, whatever the Animations setting.

---

## v0.24.1 (2026-12-01, cache v119)

**Fixed**
- After a deploy, a new version now picks up the files actually on the server instead of older copies the browser kept, and a refresh gets the new files.
- With reduced motion, the splash shows its logo and bubbles (still) instead of a blank screen. The Hall of Fame gold ring keeps its ring when animations are off.

---

## v0.24.0 (2026-12-01, cache v118)

**Added**
- A seating picker in the add-a-spot form (removed again in v0.25.0).

**Fixed**
- On phones, the account menu stops above the bottom bar and scrolls to its last item.

---

## v0.23.0 (2026-12-01, cache v117)

**Added**
- **"A new version is ready"** prompt with a Refresh button when an update has installed. Nothing reloads without a tap. The app checks for updates whenever it comes back into view.

**Fixed**
- Toasts are readable in dark mode.

---

## v0.22.0 (2026-12-01, cache v116)

**Changed**
- **Design system** across the app: one scale for corner radii, layered shadows, soft borders and motion timing. Buttons and chips press in slightly when tapped; gold buttons get a gold shadow.
- One selected state for chips (gold outline, gold tint and a check).
- Scrolling areas in modals, the admin panel and the desktop list fade at their edges.
- Reduced-motion users get no transitions or animations.

**Fixed**
- Sign-in links and error text are easier to read in both themes.

---

## v0.21.4 (2026-12-01, cache v115)

**Added**
- Favicons, a `robots.txt`, a sitemap and a styled 404 page (available offline).

**Changed**
- Borderless app icons.
- About and the Privacy Policy no longer use em dashes.

---

## v0.21.3 (2026-12-01, cache v114)

_v0.21.0 to v0.21.2 were never released; the version went straight from 0.20.2 to 0.21.3._

**Changed**
- **Spot view redesign.** On phones, one sheet opens at about a third of the screen (cover, name, rating, chips, and Check in / Directions / Share) and expands to nearly full height with a swipeable photo gallery, all five rating categories as bars, Good to know, Vibe, Last checked in and reviews. Close with ✕, by dragging down or by tapping the map; Back steps full, then peek, then closed. Desktop keeps its side panel.

**Fixed**
- Dark-mode contrast in the spot view, the review form, gold buttons and the bottom-bar Add button.

---

## v0.20.2 (2026-11-01, cache v110)

**Fixed**
- Add sits exactly in the centre of the bottom bar, and the bar clears the phone's home indicator.

---

## v0.20.1 (2026-10-31, cache v109)

**Changed**
- Check-ins are private: other people see totals and "last checked in", not who checked in. "This week" and The Usual's progress use totals.
- Privacy Policy and Terms explain private check-ins and give a contact address.

---

## v0.20.0 (2026-10-31, cache v108)

**Changed**
- The server now confirms check-ins (within 250 m, at most every 8 hours) and Hall of Fame titles. Your location is used for the check and not stored.
- Trying to post a second review for a spot offers to edit your existing one.
- Admin panel: a Badge check list that flags saved badges the rules can't confirm. It only reports.
- The Privacy Policy now says exactly when your location is used (Near me, check-ins, Hết bia, and the address lookup for a new pin).

---

## v0.19.1 (2026-10-31, cache v107)

**Security**
- Stored text and links are escaped everywhere they're shown, and photo links must point at the app's own storage.

**Fixed**
- Hết bia shows once on the spot page, not twice.

---

## v0.19.0 (2026-10-31, cache v106)

**Added**
- **Hết bia** ("out of beer"): signed-in users within 250 m of a spot can flag that it has run out, or say the beer's back. The pin fades and gets a red tag, the list and popup show it, and the spot leaves "Open now". A flag clears at 6am Hanoi time. Explained in Help.

---

## v0.18.1 (2026-10-31, cache v105)

**Changed**
- "District" is now "Area" in filters, forms, spot details, badges (Area Explorer, Area Champion; everyone keeps what they earned), Help, the Admin panel and the spots CSV.

**Fixed**
- Cancelling an edit no longer throws away an add-a-spot draft.

---

## v0.18.0 (2026-10-31, cache v104)

**Added**
- The edit form can move a spot's pin (drag on desktop, "Move pin on map" on phones), with Undo and an optional address update.
- One-line hints on the vibe and verified filters.

**Changed**
- Distance options are 500m, 1km, 5km and Any (saved choices move to the nearest option).
- Reviews and notifications show relative dates ("4 months ago"), with the exact date on hover.
- Notifications name their spot.
- "No food rating yet" instead of a missing row.
- Guests see one sign-in card instead of a review form they can't use.
- On phones the search bar hides on spot details and spot forms.
- Screen readers get names for every close, clear and delete button and for map markers.

**Fixed**
- Pages are saved for offline use reliably (fixed a service worker error).
- The Near me label stays on one line.

---

## v0.17.0 (2026-10-31, cache v103)

**Changed**
- The invite code is gone from sign-up; roles are set by the server.
- Only Active members and admins can verify spots.
- Readable messages when a name is taken, reserved, blank or too long (on sign-up and rename), and when a check-in comes too soon.

---

## v0.16.0 (2026-10-31, cache v102)

**Changed**
- **Add a spot:** a draggable pin drops as the form opens; the form shows the pin and address instead of coordinates; hours start empty with an "I'm not sure" option; price is picked with chips; afterwards the app offers "Rate it now?".
- The account button is a pill, and both menus are labelled.

**Fixed**
- Buttons on light map popups were invisible.
- An auto-filled address no longer starts a draft on its own.

---

## v0.15.0 (2026-10-31, cache v101)

**Changed**
- A burger menu button replaces the arrow next to the title.
- The age check is part of the welcome card (one screen instead of two).
- The install banner appears only after you save a spot or check in.
- Games and Add spot each have one entry point.
- Like is for photos, Save is for spots, and the wording says so.
- Lost spots and Ghost pins are one page.
- The account menu is grouped into sections.
- The Usual now means 5 check-ins at the same spot; badge wording and counts corrected.

---

## v0.14.0 (2026-10-31, cache v100)

**Changed**
- The list shows only the spots inside the current map view.
- Top rated needs reviews from at least two different people and weights rating counts more firmly.

**Fixed**
- Spots failing to open after a quick Back.

---

## v0.13.0 (2026-10-31, cache v99)

**Changed**
- **Top rated** uses a weighted score, counts only each person's latest review, leaves out a spot creator's own review, and explains its order.
- If you've already reviewed a spot, the app offers to edit your review instead of adding a second.
- Beer Sommelier is earned for rating beer at 10 spots, whatever the score.
- "No check-ins yet" instead of "Not yet confirmed".

---

## v0.12.0 (2026-10-31, cache v98)

**Added**
- Drafts: an unfinished add-a-spot form (fields, pin and map view) and an unfinished review (text and ratings) survive closing or losing the page.

**Fixed**
- An unsaved review is kept when a photo finishes uploading.
- The open panel no longer rebuilds itself when the phone wakes up.

---

## v0.11.0 (2026-10-31, cache v97)

Version set for the sign-in and UX fixes batch (v0.10.10 to v0.10.22). No further changes.

---

## v0.10.10 to v0.10.22 (2026-10-31, cache v85 to v97)

**Changed**
- **Sign-in:** real forms (Enter submits, password managers work), 16px fields 44px tall, a loading state, and specific errors shown inline instead of in popups. The captcha uses the light theme, resets after a failed attempt and offers a retry if it fails.
- Announcements show to returning visitors only.
- Spot details and the add-a-spot form open scrolled to the top.
- The opening map view frames all the spots, and the map resizes properly on rotation.
- Added a proprietary licence and copyright notice.

**Fixed**
- Grey map when zooming in on spots close together.

---

## v0.10.9 (2026-10-10, cache v84)

**Changed**
- The "Local-only" vibe is now "Local favourite".

---

## v0.10.8 (2026-10-10, cache v83)

**Added**
- A celebration when you confirm your email after signing up.

---

## v0.10.7 (2026-10-10, cache v82)

**Ops**
- **Moved to bachoi.app.** The app is served from the custom domain at the root; share, invite and preview links all use the new address.

---

## v0.10.6 (2026-10-10, cache v81)

**Fixed**
- The basemap no longer shows a watermark.

---

## v0.10.5 (2026-07-12, cache v80)

**Fixed**
- Removed a duplicate welcome-card style.

---

## v0.10.4 (2026-07-12, cache v79)

**Changed**
- Code cleanup: removed a dead function and unused CSS.

---

## v0.10.3 (2026-07-12, cache v78)

**Added**
- **Part of the Family** badge, with an onboarding checklist that leads up to it.

---

## v0.10.2 (2026-07-12, cache v77)

**Ops**
- Added privacy-friendly Cloudflare Web Analytics.

---

## v0.10.1 (2026-07-11, cache v76)

**Changed**
- Newcomers can upload photos, up to 3 in total.

---

## v0.10.0 (2026-07-11, cache v75)

**Added**
- **Invite friends:** shareable invite links, credited to you when a friend signs up.

---

## v0.9.9 (2026-07-11, cache v74)

**Added**
- **Lists:** curated, shareable lists of spots.

---

## v0.9.8 (2026-07-11, cache v73)

**Fixed**
- A second Back after opening a panel no longer exits the app.

---

## v0.9.7 (2026-07-11, cache v72)

**Added**
- **Bia Hơi Wrapped**, a personal recap, and a tracker of the areas you've explored.

---

## v0.9.4 to v0.9.6 (2026-07-11, cache v71)

_These were not logged one by one; they reached the repo together in a single sync commit._

**Added**
- List sorting: Top rated (weighted, so one 5-star review doesn't beat several good ones), 🔥 This week (most check-ins in the last 7 days) and Newest.

**Ops**
- The public repo now tracks only the files the live site needs; internal docs, database scripts and backups stay private.

---

## v0.9.3 — new logo card + SEO polish

**Changed**
- Swapped in the new **nón lá logo** share card (`og-card.png`) and lengthened the page `<title>` + meta description so Google search snippets read better. (Share-card image now resized to exactly 1200×630 and compressed under 1 MB.)

---

## v0.9.2 — content moderation + share cards

**New — moderation** _(run `reports_setup.sql`)_
- **Users can now report reviews, photos and replies** (spots were already reportable). A ⚑ Report action opens a reason picker + optional note.
- **Admin → Reports** now has a second section listing reported reviews/photos/replies, each with a preview, reason and reporter. Actions: **Dismiss**, **Remove** the content, or **Remove user** for repeat offenders. The tab badge counts spot + content reports together.
- Reports are admin-only to read; a user can't report the same item twice; nothing auto-hides (queue-based, you stay in control).

**New — social share cards**
- Added Open Graph / Twitter meta tags + a branded **1200×630 preview image** (`og-card.png`), so links shared to Facebook, Zalo, Messenger, X etc. show the Bác Hơi card instead of a bare URL.

---

## v0.9.1 — profile-picture fix + storage security

**Fixed**
- **Changing your profile picture works reliably.** Avatars now upload as a unique file each time (no more blocked "overwrite" — the cause of "new row violates row-level security policy"), the profile switches to it immediately, and the previous avatar file is deleted to save space.

**Security** _(run `storage_security_setup.sql`)_
- **Tightened `spot-photos` bucket permissions** — only a file's **owner or an admin** can delete/overwrite a file (was: any signed-in user, via the API). Public read + normal uploads unchanged.

---

## 🏷️ v0.9.0 — feature-complete, launch candidate

Milestone marking the app as feature-complete and security-hardened, entering the soft-launch / final-testing phase. Everything since v0.8.0, in brief:
- **Social layer:** public member profiles (bio, Top spots, follower counts), one-way follow, Everyone/Following feed toggle, friends leaderboard filter.
- **Living archive:** nearby-gated check-ins + "last checked in" freshness, community at-risk flags + admin-confirmed closures, Lost Spots memorial + ghost pins, logo dropdown menu.
- **Discovery:** multi-select vibe filter, 🔀 Random (on-screen) picker.
- **Trust & legal:** Privacy Policy, Terms, 18+ gate; About + full **Help & FAQ**.
- **Performance/cost:** client-side image compression + size cap + long cache headers.
- **Security:** role-escalation hole closed (RPC-gated role changes), Cloudflare Turnstile captcha on auth, admin full account removal, self-service password reset, unique display names.
- **Codebase:** refactored from one 3,700-line file into `index.html` + `styles.css` + `app.js`; `README.md` + `ARCHITECTURE.md` added.

---

## Planned / Outstanding (not yet built)

_Written at v0.9.0. Since then the custom domain (v0.10.7), analytics (v0.10.2), Privacy Policy, Terms and the 18+ check have shipped. The current prioritised list is kept privately in `PROGRESS-CHECKLIST.md`._

- **Automated backups** (an in-app one-click backup exists; automation is still to do).
- **Bucket file-size + image-type limit** (Supabase → Storage → `spot-photos` → Settings).
- **Cross-device test pass**: iOS Safari, Android, desktop.
- Act on **tester feedback**.
- _Later:_ push notifications.

---

## 2026-07-07 — image compression + size cap (shell v56)

**Changed**
- **Photo uploads are now compressed harder** — resized to 1280px max and JPEG-optimised with an iterative quality step to keep each photo under ~900 KB (was 1600px/0.82 with no real cap). Still clear on phones, but far smaller — the single biggest lever on storage + bandwidth.
- **Avatars compressed too** — resized to 400px (they display tiny), typically ~30–60 KB.
- **Hard guards** — non-image files rejected; absurdly large originals (>25 MB) rejected before processing.
- **Long cache header** (`cache-control: 30 days`) on uploaded spot photos so repeat views don't re-spend egress.

_Recommended one-time Supabase settings (dashboard → Storage → spot-photos bucket → Settings): set a File size limit of ~2 MB and restrict Allowed MIME types to images — a server-side backstop behind the client compression._

---

## 2026-07-07 — header tweaks (shell v55)

**Changed**
- More space between the logo and the "Bác Hơi" wordmark in the header.
- Removed the duplicate "About Bác Hơi" item from the account menu (it now lives in the logo menu).

---

## 2026-07-07 — More button + Phase 2 Step C: memorial + ghost pins (shell v54)

**Fixed**
- **"⋯ More" button** now matches the other action buttons — it was a `<details>/<summary>` that rendered inconsistently; it's now a normal button opening a clean **Options** modal (Report / Edit / Status / Delete).

**Added — Phase 2 Step C (the archive payoff)** _(no new SQL)_
- **Logo dropdown menu** — tapping the top-left logo opens: Home, About, **Lost spots**, a **Ghost pins** toggle, and a live archive stat ("X documented · Y lost").
- **Lost spots memorial** — permanently-closed spots leave the normal map/list and live in a memorial view, each with its photo, closing date, and an auto-epitaph (its best review).
- **Ghost pins** — closed spots can be shown on the map as faint grey pins (off by default, toggled from the logo menu; remembered).
- **Header chevrons** — small ▾ indicators on the logo and the profile avatar so it's clear they open menus.

_Phase 2 complete. Remaining polish/ideas (later): "still here?" nudges, "last confirmed by you" credit, mission-framed profile stats._

---

## 2026-07-07 — toast fix + Phase 2 Step B: closure flow (shell v53)

**Fixed**
- **Toasts no longer clip or vanish too fast** — long messages now wrap within the screen (max-width, centered) instead of running off both edges, and the display time scales with message length (≈2.6–7 s).

**Added — Phase 2 Step B (closure flow)** _(no new SQL)_
- **Community "Might be closing" flag** — a new report reason lets anyone flag an at-risk spot; it lands in the admin queue.
- **Admin confirm** — the admin Status dialog now has a "⚠ Mark as at-risk" toggle, and setting a spot to Closed stamps a `closed_at` date (for the upcoming memorial).
- **"⚠ At risk" badge** shows on the spot detail and peek for confirmed at-risk spots.

_Next in Phase 2 (Step C): the logo-menu Lost Spots memorial + toggle-able ghost pins, and the header chevrons._

---

## 2026-07-07 — feed fixes + Phase 2 Step A: check-ins (shell v52)

**Fixed (Latest feed)**
- Removed the duplicate "⚲ Filter spots" button (the toolbar "Filters" stays).
- "What's New" title is now centered and larger.
- Feed cards now show **author attribution** ("by <name>") on every item, in both Everyone and Following.

**Added — Phase 2 Step A** _(needs `phase2_archive_setup.sql` run in Supabase)_
- **Check-ins + freshness** — each spot shows a "🕓 Last checked in …" line and a **✓ Check in** button. Checking in is **nearby-gated** (geolocation must place you within ~250 m) and **rate-limited** to once per spot per 8 h. A trigger keeps `spots.last_checkin_at` fresh.
- Schema also adds `at_risk` / `closed_at` / `closed_note` for the upcoming closure + memorial steps.

_Next in Phase 2: community at-risk flags + admin-confirmed closures, then the logo-menu memorial with ghost pins + header chevrons._

---

## 2026-07-07 — Phase 1: feed toggle + leaderboard (shell v51)

**Added** _(no new SQL — reuses the follows table)_
- **Everyone / Following toggle** on the Latest feed. "Following" shows activity (new spots, reviews, photos) only from people you follow; when you follow no one yet, it suggests top contributors with a one-tap Follow.
- **Leaderboard All / Following filter** — compare your contributions with just the people you follow (you're always included), or everyone.

---

## 2026-07-07 — Phase 1: profiles + follow (shell v50)

**Added** _(needs `phase1_social_setup.sql` run in Supabase)_
- **Follow** — one-way follow/unfollow button on member profiles, with live **follower / following** counts.
- **My Top spots** — pick and order up to 5 recommended spots (from spots you've reviewed or saved); shown on your profile for others to try.
- **Bio** — a short (160-char) editable line on your profile.
- **Members-only profiles** — profile pages now require sign-in to view; logged-out visitors get a "members only" prompt (the per-user public/private toggle was dropped as agreed).

_Next in Phase 1: the Everyone/Following feed toggle and the friends leaderboard filter (Step 3)._

---

## 2026-07-07 — Vietnam-wide copy (shell v49)

**Changed**
- **Vietnam-wide wording** — welcome screens, share text, quests subtitle, About, and the manifest description now read "Vietnam" instead of "Hanoi", so the app frames nationwide with Hanoi kept as the origin ("born in Hanoi"). Hanoi remains the core for the District Champion badge (12 urban districts).

---

## 2026-07-07 — badge card, unique names, About (shell v48)

**Added**
- **Badge celebration card** — earning a badge now shows a large centered card (big icon, badge name + description, confetti) that lingers ~4.5s and fades, replacing the quick 3s toast. Taps pass through so it never blocks what you're doing.
- **Unique display names** — sign-up and rename now reject names that are already taken (case-insensitive) or reserved (admin, official, moderator, etc.). Run `unique_usernames_setup.sql` for the database-level guarantee (finds existing duplicates first, then adds a unique index).
- **About Bác Hơi** — a new "About" screen in the account menu: what the app is, community-run, a responsible-drinking note, and links to Privacy & Terms. Contact detail to follow with the project email.

_Broader anti-abuse (captcha on sign-up, Cloudflare rate-limiting) remains part of the paid/domain phase._

---

## 2026-07-07 — newcomer limit + review fixes (shell v47)

**Changed**
- **Newcomer review limit raised** 100 → **250 characters**.
- **Faster Active status** — writing **2 reviews** now auto-promotes a Newcomer to Active (was 3 reviews + 1 spot, or 5 spots). The profile quest simplified to a single "Write 2 reviews" path.

**Fixed**
- **Review "Show more"** — the trailing "…" no longer stays visible when a review is expanded; it shows only while collapsed, so a fully expanded review reads cleanly with just "Show less".

---

## 2026-07-07 — legal + age gate (shell v46)

**Added**
- **18+ age gate** — a blocking first-load screen asking users to confirm they're 18 or older, with a responsible-drinking note and links to the Terms and Privacy Policy. Remembered via localStorage (`bhAge18`) so it only appears once; "I'm under 18" shows a polite block. _(Future: optional birthdate entry once the custom domain is set up.)_
- **Privacy Policy** — in-app screen (`showPrivacy`) covering account email, user-posted content, geolocation for Near me (not stored server-side), local storage, Supabase/cloud storage, no data sale, user deletion rights, and 18+ scope.
- **Terms of Use** — in-app screen (`showTerms`): 18+ eligibility, community/accuracy disclaimer, user-content licence, acceptable use, alcohol/responsibility clause, liability disclaimer, third-party services, and **Vietnam** governing law.
- Both reachable from the **account menu**, the **sign-in modal**, and the **age gate**. Contact address deliberately left as a placeholder until a project email exists.

---

## 2026-07-07 — peek address + open details (shell v45)

**Changed**
- **Address back on the peek** — a muted one-line address (📍) now sits under the chips so the peek isn't bare. Overall beer-glass rating stays in place next to reviews + price.
- **Details always visible** — in the expanded spot view, the category ratings (beer quality, food, atmosphere, etc.) plus District / Address / Seating / Payment are no longer hidden behind a "Details ▾" dropdown; they show by default.

---

## 2026-07-07 — peek bar redesign (shell v44)

**Changed**
- **Peek bar redesign** — the spot preview no longer clips at the bottom. Height is now **adaptive** (fits its content instead of a hard 180px cap), the name **clamps to two lines**, rating + reviews + price sit on **one line**, and a **"Swipe up for details" footer** is pinned with a hairline so it's always visible. Chips shown: **Verified**, **Open now / Closed**, and up to **2 vibes**. The address was dropped from the peek (still in the full detail sheet).

---

## 2026-07-07 — What's New feed + bug batch (shell v43)

**Added**
- **"What's New" feed replaces Explore** — the first island button is now **✨ Latest**, opening a feed of recent activity (new spots, new reviews, new photos, newest first) instead of a flat rating-sorted list of every spot. Tapping any item opens that spot.
- **"Find" via surfaced filters** — the What's New panel keeps the search box and a **⚲ Filter spots** button on top, opening the existing district / vibe / rating / price filters. Proximity (Near me) + these filters together cover "find a spot" without a redundant list view.
- **Richer peek bar** — the pop-up spot preview now shows up to 2 **vibe chips** and the **price per glass** alongside the rating, so users can judge a spot without opening the full sheet.

_Note: "Photo of the Month" (most-liked photo → uploader, ×N with a Gallery Legend prestige tier) was already live via the monthly-awards system; no change needed._

**Fixed**
- **Add-spot reopen** — dropping a pin now remembers the location (`_addDraftCoords`). If you close the add sheet before saving, tapping **Add** reopens the form at the same pin instead of forcing a restart. Draft clears on cancel and on successful save.
- **Near-me overriding everything** — the geolocation callback only re-renders the list when no other panel/peek is open, so opening Profile (or anything else) while Near me is active no longer snaps back to the near-me list.
- **Near-me active state** — the island button now clearly highlights gold when active (`.fi-near-on`) and returns to normal when cleared.
- **False guest text** — spot sheet no longer tells signed-out users "You can still add spots without an account." Auth prompt now reads "Sign in to add spots, rate & review."

**Security**
- **Removed the admin key code.** The hard-coded `ADMIN_CODE` and its client-side role check are gone — no one can read the source to grant themselves admin. Admin is now only grantable by an existing admin.

---

## 🏷️ v0.0.1 — 2026-07-03 — baseline save-state

First tagged version. Captures the app after the badge rework, monthly awards,
notifications, and header streamline. `APP_VERSION` added (shows in the account
menu footer); see `VERSION.md` for the full feature manifest. Everything from
here is v0.0.2+ (UX overhaul: colour, typography, spot sheet, island, logo action).

---

## 2026-07-03 — Back button rebuilt (bulletproof) + peek swipe — ⏳ pending deploy

### Fixed
- **Back button (real fix).** The re-arm approach relied on pushing history *during* the back event, which mobile browsers silently drop — so back exited the app after two presses. Rewrote navigation to push **one real history entry per level on the opening tap** (`navPush(sig)`, re-render-safe), with every panel/peek/modal/list opener migrated to its own signature and in-app "← back" links routed through `history.back()`. Back now walks detail → list → map → exit, verified against 4 flows in a simulation. Removed the old `_histPushed`/re-arm machinery.
- **Peek swipe-up** — grab handle + "tap or swipe up for details ↑" hint, plus an upward-swipe gesture to expand.
- Cache → v41.

---

## 2026-07-03 — v0.8.x: typography + contrast, Save/back/dark fixes — ⏳ pending deploy

Closes the v0.8.x UX overhaul. Also in this batch: Save button restyled to match Share; back-button re-arm (walks detail → list → map, exits only at root); dark-mode **toggle switch** in the menu.

### Changed / Fixed
- **Typography bump** — lifted the main reading text out of the 11–13px range: review text, spot-detail rows, list meta, muted helpers, modals, reviewer line, rating grid now 13–14px (base body already 16px).
- **Contrast (WCAG AA)** — darkened `--muted` (#857c6b → #6b6457) so secondary text clears 4.5:1 on the warm surfaces in light mode (dark-mode muted already passed).
- **Save button** — dropped the odd muted-pill styling; now matches Share, turns gold only when saved.
- **Back button** — registers a history entry for the list/peek too, and re-arms after each level, so the phone back button closes sheets in order and only exits at the map.
- **Dark mode** — menu now has a proper on/off **toggle switch** (gold when on), flips in place.
- Cache → v38.

---

## 2026-07-03 — v0.8.x: spot-sheet reorder (decision-first) — ⏳ pending deploy

### Changed
- **Spot detail reordered to lead with the decision** — top now shows name, verified/open chips, hero photo, overall rating, and a compact **Price · Hours · Distance** row. Secondary info (5-category breakdown, District, Address, Seating, Payment, Vibe, Added by) moved into a collapsible **Details** section.
- **Actions split** — primary user actions stay prominent (Directions, Verify, Save, Share); owner/moderator actions (Report, Edit, Status, Delete) moved behind a **⋯ More** menu, so Report no longer sits next to Delete.
- Cache → v34.

---

## 2026-07-03 — v0.8.x: warm-minimal + dark-premium colour system — ⏳ pending deploy

Replaces the Old Quarter petrol scheme after design exploration (see swatch rounds).
Amber stays the single hero accent throughout — the "neutral base + one accent" pattern of top apps.

### Changed
- **Light theme "warm minimal"** — warm off-white surfaces (`--paper #ebe4d6`, `--card #f6f1e7`), **espresso chrome** (`--nav-bg #241b12`), warm ink. Fixes the harsh-white panels the right way (warmth + spacing, not a loud colour).
- **Dark theme "dark premium"** — warm near-black (`--paper #14110c`, `--card #1e1811`), amber pops hardest; dark surfaces re-tinted warm.
- **Splash → beer amber** `#a86e12` with foam-white bubbles + cream tagline (was petrol green). `manifest.json` `background_color` matches; `theme_color` → espresso.
- Petrol kept only as a subtle secondary accent (links/Save/bell) — candidate to warm up later.
- Cache → v32. Deploy `index.html` + `sw.js` + `manifest.json`.

---

## 2026-07-03 — v0.0.2: splash, island rebuild, logo home — ⏳ pending deploy

### Added
- **Animated splash** — on load, the logo fizzes in bottom-to-top over a full-screen field of rising bubbles on the Old Quarter petrol, tagline "Your Bia Hơi Map". Plays once, fades to the map when spots are ready (min ~1s so it's seen; 4.5s safety timeout).
- **Logo = home** — tapping the header logo/wordmark closes panels, clears filters, re-renders the list, and recenters the map on Hanoi.

### Changed
- **Bottom island rebuilt** → **Explore · Saved · ➕ Add · Rewards** (Add is the gold raised button). Removed Games and Me (both live in the account menu / header avatar); merged Near me + List into Explore; Rewards opens the Quests/badges screen.
- Header slimmed back down on phones (the a11y 44px min was inflating the bar; kept 44px targets in lists/forms only).

### Ops
- Cache → v28.

---

## 2026-07-03 — v0.0.2: Old Quarter colour scheme — ⏳ pending deploy

### Changed
- **New colour scheme "Old Quarter"** applied app-wide via the root variables: amber stays primary, a **petrol accent** added (`--accent` #0e6e6e, plus `--accent-dark`/`--accent-soft`), neutrals cooled from muddy brown to a cleaner petrol-grey (`--ink`, `--muted`, `--line`), and the header/island chrome is now **dark petrol** (`--nav-bg` #16302e). Dark-mode surfaces re-tinted from warm brown to petrol. Verified stays green.
- **OS splash matches** — `manifest.json` `background_color` + `theme_color` → #16302e, so the native splash blends into the app (no more flat brown).
- Cache → v26.

### Still to come in v0.0.2
- Animated in-app splash on the real logo (awaiting pick: Rise & fizz / Shine / Petrol pulse — see `splash-preview.html`).
- Spot-sheet reorder (decision-first + Details expander; owner actions into overflow), Explore/Rewards island rebuild, logo → home action, typography bump (14–16px body), and the WCAG AA contrast check. Accent (petrol) gets woven into components during those rebuilds.

---

## 2026-07-03 — Accessibility pass 1 + versioning — ⏳ pending deploy

### Added
- **App versioning** — `APP_VERSION` (0.0.1), shown in the account-menu footer; `VERSION.md` manifest.

### Changed / Fixed (a11y)
- **Modal focus management** — modals now take focus on open and restore it on close (`role="dialog"`, `aria-modal`); Escape already closed them.
- **aria-labels** on icon-only buttons (bell, hamburger, leaderboard, quests, lightbox close/prev/next) for screen readers + hover tooltips.
- **Tap targets** — island buttons ≥52px; small buttons ≥44px on phones.
- _Deferred to v0.0.2 visual pass:_ body-text size bump + full colour-contrast audit (grouped with the new colour scheme). Cache → v25.

---

## 2026-07-03 — Streamlined mobile header — ⏳ pending deploy

### Changed
- **Mobile header decluttered** — clear split: the bottom island is navigation, the header is brand + notifications + account. On phones (≤600px): the ☰ hamburger is hidden (the island's "List" already opens the panel; hamburger still shows on tablet where there's no island), the account shows **avatar only** (name + role moved into the account menu, fixing the cut-off), and **Share** moved from a header button into the account menu (also available on desktop there). "+ Add spot" was already hidden on phones (island has Add).

---

## 2026-07-02 — Notifications & inbox — ⏳ pending deploy

### Added
- **Notifications 🔔** — a bell in the header with an unread-count badge that opens an inbox of your notifications. Fired automatically for four events: someone **likes your photo**, **replies to your review**, marks your review **helpful**, or an admin **verifies your spot**. Tapping a notification opens the relevant spot. Opening the inbox marks all read; the app polls every 90s for new ones.

### Ops
- New table `notifications` + DB triggers on `photo_likes`, `review_replies`, and `spots`; `toggle_helpful` updated to also notify the review author (`notifications_setup.sql`). All inserts happen via SECURITY DEFINER functions (RLS lets each user read/update only their own). Cache → v23.

---

## 2026-07-02 — Monthly awards (repeatable ×N badges) — ⏳ pending deploy

### Added
- **Monthly awards** — three awards crowned automatically each month: 🖼️ Photo of the Month (most-liked photo uploaded that month), ✍️ Reviewer of the Month (most reviews), 📍 Explorer of the Month (most new spots). Each win adds to a ×N count; winning the same award ×10 unlocks a prestige badge (🏛️ Gallery / Review / Explorer Legend). Shown in a new "🏅 Monthly Awards" section on the Quests screen.

### Ops
- New table `monthly_awards` + `crown_monthly_winners()` SECURITY DEFINER function + pg_cron schedule (`monthly_awards_setup.sql`). **Enable the pg_cron extension** (Supabase → Database → Extensions → pg_cron) so the 1st-of-month job runs; crowning uses Hanoi time. Test/backfill a past month with `select crown_monthly_winners('2026-06');`. Cache → v22.

---

## 2026-07-02 — Report form redesign + badge rework — ⏳ pending deploy

### Added
- **7 new badges** — 🧭 Completionist (5 fully-filled spots + photo), 🌱 Trendsetter (a spot you added draws 10 reviewers), 🏅 Century Club (100 reviews), 🍜 Foodie (Food rated on 20 spots), 🔁 The Usual (same spot 5×), 🔥 Streak (reviews across 5 weeks), 🖼️ Snapshot Star (a photo gets 15 likes). Total badges now **37**.

### Changed
- **Report a spot** — replaced the bland browser prompt with a proper in-app form matching the app style: pick a reason (Closed down · Wrong location · Duplicate · Inappropriate · Other), optional details, styled submit. Works in light & dark mode.
- **Badge thresholds raised** across the board for more grind/prestige (spec in `BADGES-PLAN.md`) — e.g. Scout 5→10, Cartographer 15→25, Regular 10→20, Critic 25→30, Trusted 3→10, Old Quarter 5→15, Tây Hồ 3→10, and **Legend 15→25 badges**. Pioneer needs 5 first-reviews. Welcome copy updated 29→37.
- **Time badges reworked to "review 3 places" (by when you post, Hanoi time)** — 🌅 Early Bird = review 3 places 9am–noon; 🌇 Golden Hours = review 3 places 5–7pm; 🌃 Night Owl = review 3 places 10pm–3am. All count distinct spots and use the review timestamp (not the spot's opening hours). Early Bird narrowed to 9am–noon so late-night reviews don't count.

### Fixed
- **Reports now save for everyone** — reporting used to silently fail for non-owner/newcomer users (blocked by the spots UPDATE RLS). New `add_report` SECURITY DEFINER RPC appends the report safely, so any signed-in user's report reaches the admin Reports tab. (Makes Safety Inspector earnable.)
- **Helpful votes now save on others' reviews** — voting used to hit the reviews UPDATE RLS and silently fail. New `toggle_helpful` RPC toggles the vote safely. (Makes Crowd Favourite & Community Pillar earnable.) _Fixed: RPC now handles the `text[]` helpful column (was erroring `COALESCE text[]/jsonb`)._
- **Replying to reviews fixed** — posting a reply failed with "permission denied for table review_replies" (missing table grants). Added grants + RLS policies (`review_replies_setup.sql`): anyone reads, signed-in users post as themselves, own/admin can delete.

### Ops
- Service-worker cache → v18. New DB functions: `add_report` (`reports_rpc_setup.sql`) and `toggle_helpful` (`helpful_votes_rpc_setup.sql`); `reviews_created_at.sql` ensures reviews have a timestamp (for Golden Hours).
- **After deploy:** an admin runs admin → **Recalc all badges** to apply the new tougher rules (this overwrites, so users drop badges they no longer qualify for — intended).
- **Deploy note:** cache → **v20**. The label/progress mismatch was a real bug, not a bad upload: the **Quests screen (`showQuests`) had its own hardcoded copy of every threshold** (separate from `badgesFor`/`badgeProgressList`), still on the old numbers and missing the 7 new badges. Now rewritten to match. **Lesson: badge thresholds live in THREE places — `badgesFor`, `badgeProgressList`, and `showQuests` — keep all three in sync.**
- New/updated SQL this round: `helpful_votes_rpc_setup.sql` (fixed for text[]), `review_replies_setup.sql`.

---

## 2026-07-01 — Games, backups, district badge, cleanup — ✅ deployed & live

### Added
- **Games & Share** — tabbed Games screen (Một Hai Ba Dô · Horse Racing · Look Up · Sevens) in the menu and the mobile island; **Share** moved to a header button (native share sheet on mobile, QR + copy link on desktop).
- **Backups** — one-click "Download full backup" (JSON) in Admin → Overview; an in-app weekly reminder bar for admins that persists until a backup is run; last-backup date stored in Supabase (`app_settings`) so it survives clearing site data / new devices.
- **"District Champion" 👑 badge** — review a spot in all 12 Hanoi urban districts; district list expanded to the real 12.
- **Photo likes** — ❤️ + live count on each photo (new `photo_likes` table).

### Changed / Fixed
- Fixed the mobile bottom-sheet closing itself when scrolling a spot's details.
- Logged-out header tidied — Join + Sign in combined into one "Sign in"; buttons no longer wrap and thicken the bar.
- Added a clear Like button inside the photo lightbox (full-screen view), not just the grid.
- Removed all "New / New this week" (list strip, island button, dedicated view); island slot is now 🎲 Games.
- Admins can now delete announcements (added the missing table-level delete grant).

### Ops
- Service-worker cache → v13. New Supabase table: `app_settings` (+ RLS/grants).

---

## 2026-06-30 (later) — Security hardening + UX fixes — ✅ deployed & live

### Security
- RLS audited across all tables; confirmed enabled everywhere.
- Closed admin role-escalation hole (profiles `protect_profile_role` trigger).
- Login now required to add spots & reviews (insert bound to `auth.uid()`); logged-out users are view-only and prompted to sign in.
- Admin moderation: can delete any photo & reply; storage deletes restricted to owner/admin.

### Added
- **Users can edit their own reviews** (ratings + text).

### Changed / Fixed
- Removed the duplicate welcome screen (fixed new-user flicker); welcome is English-only now ("Explore the map").
- iOS: added Add-to-Home-Screen install instructions (Apple has no auto-install prompt).
- Announcements: new posts no longer replace old ones; users see each unseen one in turn; admin **Manage** panel to view/edit/turn on-off/delete.
- Renamed "Bia Hơi Legends" → "Bác Hơi Legends" for brand consistency.

### Ops
- Service-worker cache → v8.

---

## 2026-06-30 — Rebrand to "Bác Hơi" + announcements — ✅ depl