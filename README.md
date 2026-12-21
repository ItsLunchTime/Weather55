# Route Weather

A static HTML5 web app that shows the **NOAA / National Weather Service forecast along a driving route**, timed to when you will reach each part of the drive. It works on phones and desktops and needs no build step and no API keys.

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
| Address search | [Nominatim](https://nominatim.org/) (OpenStreetMap) |
| Driving route | [OSRM](https://project-osrm.org/) public demo server |

## Limitations
- NWS forecasts cover only the US and its territories. Points outside that area show "No data".
- OSRM drive times assume free-flowing traffic and no stops.
- The public Nominatim and OSRM servers are free demo services with fair-use limits. For heavy use, host your own or switch to a commercial provider.

## Running
Serve the folder with any static web server, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Geolocation needs HTTPS or `localhost`. The app can be hosted on GitHub Pages as-is.
