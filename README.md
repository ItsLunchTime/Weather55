# Route Weather

A single-file HTML5 app that shows the **weather forecast along a driving route in the US, Canada and Europe**, timed to when you will reach each part of the drive. It works on phones and desktops, needs no API keys, and has no build step or server: everything is in `index.html`.

## Get the app
**[▶ Open Route Weather in your browser](https://raw.githack.com/ItsLunchTime/Weather55/claude/magical-clarke-eq4l9a/index.html)**: nothing to install. Served from this repo by [raw.githack.com](https://raw.githack.com/), a free service that serves GitHub files as working web pages.

Or download it to use from your own device:

[⬇ Download Route Weather (zip)](https://github.com/ItsLunchTime/Weather55/archive/HEAD.zip)

1. Open the downloaded zip. On a phone, tap it in your Files or Downloads app to extract it.
2. Open `index.html` from the extracted folder. It opens in your browser as the app.

Opening `index.html` on GitHub only shows its source code. GitHub displays files rather than running them, so download it first.

## Features
- Enter a start and destination anywhere in the US, Canada or Europe: a street address, a city ("Kingston, ON", "Berlin, DE", "Lisbon"), a ZIP or postal code, a landmark, or `lat, lon`. French addresses work too ("1001 Rue Sherbrooke O, Montréal, QC"). If an exact address can't be found, the app uses the street or city and says so. You can also use **◎ My location**, or tap the map and choose *Start here* or *Go here*.
- **Leave now** or **Select a time**. The time can be up to about 7 days ahead, which is about as far as the forecasts go.
- The route is sampled every 30 minutes of driving (at most 24 points). Each point gets the **hourly** forecast for your estimated arrival time there. If the hourly forecast doesn't reach that far, the app uses the day/night forecast instead.
- **US points** use NOAA's National Weather Service. **Canadian points** use Environment and Climate Change Canada, from the nearest of its ~840 forecast locations within 100 km. **European points** use the German Weather Service's (DWD) station forecasts via Bright Sky (hourly for 10 days, from the nearest station within 50 km), with MET Norway's forecast for any point that's farther from a station. Routes that cross borders switch services automatically.
- "Europe" means the whole continent, not only the EU: Iceland and Norway to Cyprus, the Canaries, Madeira and the Azores, and east to the Urals. European Turkey is included; Asian Turkey, North Africa and the Caucasus are not.
- The route line is colored by conditions: clear, chance of precipitation, rain, snow or ice, storms. Each point gets a marker showing temperature and an icon.
- A summary shows distance, drive time, temperature range, arrival time and the worst stretch of the drive.
- **Active weather alerts** (warnings, watches, advisories, special statements) from NOAA, Environment Canada and, in Germany, the DWD are listed if they are in effect while you pass through.
- °F/°C toggle (also switches miles to km). Light and dark mode.
- **Share a route.** After each search the address bar holds a link to that exact route, departure time and units, and the **🔗 Copy link** button copies it to your clipboard. Opening the link runs the route straight away. If the shared departure time has already passed, it shows leaving now instead. Links made from a downloaded copy open the online version. You can also write one by hand:
  `https://raw.githack.com/ItsLunchTime/Weather55/claude/magical-clarke-eq4l9a/index.html#from=Denver, CO&to=Chicago, IL&t=2026-12-24T15:00Z&u=C`
  (`t` is the departure time in UTC; leave it out for "leave now". `u` is `F` or `C`. Optional `fll`/`tll` give exact `lat,lon` for each end and skip the address lookup.) The part after `#` stays in your browser and isn't sent to any server.

## Data sources (all public and free)
| What | Service |
|---|---|
| US forecasts and alerts | [api.weather.gov](https://www.weather.gov/documentation/services-web-api) (NOAA NWS) |
| Canadian forecasts and alerts | [api.weather.gc.ca](https://eccc-msc.github.io/open-data/msc-geomet/readme_en/) (Environment and Climate Change Canada, MSC GeoMet) |
| European forecasts, German alerts | [Bright Sky](https://brightsky.dev/) (free JSON API for [DWD](https://www.dwd.de/) open data) |
| European forecasts (backup) | [MET Norway Locationforecast](https://api.met.no/) |
| Map tiles | [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Leaflet](https://leafletjs.com/) |
| Address search and place names | [Photon](https://photon.komoot.io/) (OpenStreetMap data), falling back to [Nominatim](https://nominatim.org/) |
| Driving route | [OSRM](https://project-osrm.org/) public demo server |

## Limitations
- Forecasts cover the US, its territories, Canada and Europe. Points elsewhere, or more than 100 km from any Canadian forecast location (parts of the far north), show "No data".
- Weather alerts in Europe are shown for Germany only. MeteoAlarm, the EU-wide warning service, doesn't let web pages read its feeds.
- Bright Sky is a volunteer-run service. If it's unavailable, European points fall back to MET Norway.
- Some European place names come from the nearest DWD weather station (for example "near Beauvais") when no town name could be looked up.
- Canadian forecasts are for the nearest town, not the exact point, and their hourly forecast covers the next 24 hours. Beyond that, Canadian points use day/night forecasts.
- OSRM drive times assume free-flowing traffic and no stops.
- The public Nominatim and OSRM servers are free demo services with fair-use limits. For heavy use, host your own or switch to a commercial provider.

## Running
Download `index.html` and open it in any modern browser: double-click it on a computer, or open it from your phone's Files app. You need an internet connection, because the map, routes and forecasts are fetched live.

Notes:
- The ◎ "my location" button needs the browser's location permission. Some mobile browsers don't allow location for files opened from disk. If yours doesn't, tap the map to set your start point instead.
- If you'd rather host it, any static web server (or GitHub Pages) can serve the same file as-is.

## License
[MIT](LICENSE) © 2026 ItsLunchTime. Weather data comes from NOAA/NWS (public domain), Environment and Climate Change Canada ([Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada)), Deutscher Wetterdienst ([open data terms](https://www.dwd.de/EN/service/copyright/copyright_node.html)) via Bright Sky, and MET Norway ([CC BY 4.0](https://api.met.no/doc/License)). Map data © OpenStreetMap contributors (ODbL).
