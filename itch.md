# itch.io

The island's third address, kept in step with `main` by
`.github/workflows/itch-upload.yml`: every push builds the browser's half of the
game and hands it to itch.io with **butler**, itch.io's own uploader. Nothing is
downloaded, unzipped or uploaded by hand after the once-only setup below.

## What the workflow uploads

The same half the Game Jolt zip holds — `index.html`, `manifest.json`, `styles`,
`src`, `vendor` and `assets` — with `index.html` at the top of the upload and
every path relative, which is what an HTML5 game there is. The server, the
`Dockerfile`, `render.yaml` and the notes stay out of it. The page's cover is not
part of it either: a picture the page shows is not a file the game is played
from, and no upload sets one.

A copy served as plain pages keeps no rooms of its own: `src/net.js` asks the
island's own addresses for one, and the island's server lets any page knock, so a
friend playing on itch.io meets a friend on GitHub Pages, Render or the island's
own address in the same room. A save is kept in that page's own browser storage.

The upload goes to a channel named `html5`; the version on it is the game's own
`0.1.0` with the run's number after it, so the build list says which push it was.
A push replaces the build that is already there rather than adding another.

## Once, on itch.io

1. Log in, then **Upload game** (or, for a page that exists already, open it and
   choose **Edit game**).
2. **Kind of project: HTML.** This is the setting that makes the game playable on
   the page rather than a file to download, and it has to be HTML before a
   browser build can be marked as one.
3. Title `Islefall`, and in **Project URL** just `islefall`, which makes the page
   `https://stonky73.itch.io/islefall`. Save the page. It can stay a draft while
   you get the key below in place.
4. **API key:** open https://itch.io/user/settings/api-keys and generate one. Its
   row is the one whose **source** says `wharf`, which is butler's name on
   itch.io. (`butler login` on a computer creates the same kind of key.) Copy it.

## Once, on GitHub

In this repository: **Settings → Secrets and variables → Actions**.

- **Secrets → New repository secret:** `BUTLER_API_KEY`, and paste the key. It is
  never printed in a run's log, and it is never written into a file here.

The address the game is pushed to is already in the workflow, as
`stonky73/islefall` — the two halves of `https://stonky73.itch.io/islefall`, all
lower case, exactly as `butler push` wants it. Nothing else has to be set. If the
address on itch.io ever changes, a repository **variable** named `ITCH_TARGET`
overrides it without touching the file.

Until the key is there, the workflow stops at its first step and the run's summary
says so. That is a red run, on purpose: nothing reached itch.io, and a green one
would say it had.

## The first run

- **Actions → itch.io → Run workflow**, or push anything to `main`. It takes
  about half a minute.
- On the game's itch.io page, **Edit game → Uploads**: the build is there, named
  `html5`. Tick **This file will be played in the browser** and save the page.
  That tick is once: later pushes replace that same build, and the tick holds.

The page then plays the island at its own address. Nothing else is needed on
itch.io for later pushes — the upload keeps its place in the page's list.

## The cover

The picture the island is found by on itch.io — its cover, in the browse lists and
on the game's own page — is set on the page and never by an upload: butler pushes
the files the game is played from, and itch answers no API for a page's pictures.
So it is one upload by hand, and the run that cuts Game Jolt's pictures cuts this
one from the same icon.

Every push to `main` leaves it at `itch/cover.png`: the island in the middle of its
own blue at exactly 630 by 500, which is the box itch shows a game's cover in, so
nothing of the ship, the cave or the survivor is cropped off.

1. On a phone, tap
   https://christopherstones57-tech.github.io/Islefall/itch/cover.png and, if iOS
   asks, choose **Save to Photos** or **Save to Files**.
2. Open the game's page, choose **Edit game**, then **Cover image**, and pick the
   picture.
3. Save the page. The cover holds from then on; it needs doing again only if the
   icon changes.

Until that first push has run, the picture is not there yet. The icon itself,
`assets/icon.png`, is served at
https://christopherstones57-tech.github.io/Islefall/assets/icon.png and can be
handed over in the same way, though it is square: itch will crop it top and bottom.

## If a push fails

- **401 / "invalid API key":** the key was revoked or mistyped. Make a new one at
  https://itch.io/user/settings/api-keys and replace the `BUTLER_API_KEY` secret.
- **`project not found`, or `user/game` refused:** `ITCH_TARGET` names a page
  that does not exist yet, or is not spelled as the page's address is. It is
  lower case, and the second half is the address's last part, not the title.
- **The upload is not on the page after a successful push:** the page's kind is
  not HTML, or the upload has not been ticked as played in the browser. Both are
  on **Edit game**.
