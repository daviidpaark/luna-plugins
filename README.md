# luna-plugins

Plugins for [TidaLuna](https://github.com/Inrixia/TidaLuna), a client mod for TIDAL's desktop app.

| Plugin | What it does |
| --- | --- |
| **Random Library** | Your saved albums and followed artists in a shuffled, searchable grid. An artist's page groups their discography by edition and shows what you've saved. |
| **Release List** | New and upcoming releases from the artists you follow, day by day, with range, type and library filters. |
| **Library Badges** | Shows which albums and artists are in your own Navidrome, Plex, Jellyfin or Spotify library, with links to get what's missing. It runs [library-badges](https://github.com/daviidpaark/library-badges) inside TIDAL. |

Random Library and Release List add an entry below **Albums** in TIDAL's sidebar and use TIDAL's own right-click menus.

## Install

1. Install [TidaLuna](https://github.com/Inrixia/TidaLuna).
2. Open **Luna Settings** > **Plugin Store** and add this address:

   ```text
   https://github.com/daviidpaark/luna-plugins/releases/latest/download/store.json
   ```

3. Install the plugins you want. Library Badges runs native code, because it talks to your own servers without the browser's cross-origin limits.

## Notes

- **Release List** covers the last 180 days. The first sync takes a few minutes with thousands of followed artists; later ones read only what changed. It refreshes once a day when opened.
- **Coming Soon:** TIDAL often gives a release a later date than the day it came out. A release counts as out once all of its tracks can be played, and is listed on the day that was noticed, or about when it was uploaded.
- **Library Badges** has no servers set up at first. Add yours in its settings. A [Streaming Library](https://github.com/daviidpaark/streaming-library) container for Tidal adds a Tidal badge for albums you saved and artists you follow.
- **Streaming Library:** Random Library and Release List can send what they load to a Streaming Library container with `PROVIDER=tidal`, so you can browse it from a phone. Enter its sync port address (for example `http://192.168.1.100:8091`) in either plugin's settings and press **Sync now**; after that they send on each refresh. They send from TIDAL's Node side, so plain `http` LAN addresses work.

## Develop

Library Badges is built from a copy of [library-badges](https://github.com/daviidpaark/library-badges) in the folder next to this one.

```bash
git clone https://github.com/daviidpaark/library-badges
git clone https://github.com/daviidpaark/luna-plugins
cd luna-plugins
pnpm install
pnpm watch
```

`pnpm watch` serves a **DEV** store that shows up in Luna's Plugin Store. `pnpm check` checks types.

## Icons

- [Lucide](https://lucide.dev), ISC License, © Lucide Icons and Contributors.
- The sidebar entries use icons from TIDAL's own app.

## Disclaimer

This project is independent and is not affiliated with, sponsored by, or endorsed by TIDAL or TidaLuna.

## AI Disclosure

> [!NOTE]
> This is a personal homelab project developed with the assistance of **Claude Code (Claude Opus)**. It is shared publicly for other TIDAL and TidaLuna users. Feedback and issue reports are welcome.

## License

[MIT License](LICENSE) © 2026 David Park
