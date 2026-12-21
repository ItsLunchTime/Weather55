# Route Weather

A single-file HTML5 app that shows the **NOAA / National Weather Service forecast along a driving route**, timed to when you will reach each part of the drive. It works on phones and desktops, needs no API keys, and has no build step or server: everything is in `index.html`.

## Get the app
**[▶ Open Route Weather in your browser](https://raw.githack.com/ItsLunchTime/Weather55/HEAD/index.html)**: nothing to install. Served from this repo by [raw.githack.com](https://raw.githack.com/), a free service that serves GitHub files as working web pages.

Or download it to use from your own device:

[⬇ Download Route Weather (zip)](https://github.com/ItsLunchTime/Weather55/archive/HEAD.zip)

1. Open the downloaded zip. On a phone, tap it in your Files or Downloads app to extract it.
2. Open `index.html` from the extracted folder. It opens in your browser as the app.

Opening `index.html` on GitHub only shows its source code. GitHub displays files rather than running them, so download it first.

## Features
- Enter a start and destination as an address, a city, or `lat, lon`. You can also use **◎ My location**, or tap the map and choose *Start here* or *Go here*.
- **Leave now** or **Select a time**. The time can be up to about 7 days ahead, which is as far as NOAA forecasts go.
- The route is sampled every 30 minutes of driving (at most 24 points). Each point gets the NWS **hourly** forecast for your estimated arrival time there. If the hourly forecast doesn't reach that far, the app uses the 12-hour period forecast instead.
- The route line is colored by conditions: clear, chance of precipitation, rain, snow or ice, storms. Each point gets a marker showing temperature and an icon.
- A summary shows distance, drive time, temperature range, arrival time and the worst stretch of the drive.
- **Active NWS alerts** (warnings, watches, advisories) along the route are listed if they are in effect while you pass through.
- °F/°C toggle (also switches miles to km). Light and dark mode.

## Data sources (all public and free)
| What | Service |
|---|---|
| Weather forecasts and alerts | [api.weather.gov](https://www.weather.gov/documentation/services-web-api) (NOAA NWS) |
| Map tiles | [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Leaflet](https://leafletjs.com/) |
| Address search | [Photon](https://photon.komoot.io/) (OpenStreetMap data), falling back to [Nominatim](https://nominatim.org/) |
| Driving route | [OSRM](https://project-osrm.org/) public demo server |

## Limitations
- NWS forecasts cover only the US and its territories. Points outside that area show "No data".
- OSRM drive times assume free-flowing traffic and no stops.
- The public Nominatim and OSRM servers are free demo services with fair-use limits. For heavy use, host your own or switch to a commercial provider.

## Running
Download `index.html` and open it in any modern browser: double-click it on a computer, or open it from your phone's Files app. You need an internet connection, because the map, routes and forecasts are fetched live.

Notes:
- The ◎ "my location" button needs the browser's location permission. Some mobile browsers don't allow location for files opened from disk. If yours doesn't, tap the map to set your start point instead.
- If you'd rather host it, any static web server (or GitHub Pages) can serve the same file as-is.

## License
[MIT](LICENSE) © 2026 ItsLunchTime. Weather data comes from NOAA/NWS (public domain). Map data © OpenStreetMap contributors (ODbL).
