# Almanac

A field almanac for sun times, moon phases, daylight curves, personal notes and the sky events of the year. Built with plain HTML, CSS and JavaScript.

**Live demo:** https://ayo-2010.github.io/almanac/

## Screenshots

### Homepage
![Homepage](./assets/screenshots/homepage.png)

### Mobile view
![Mobile view](./assets/screenshots/mobile.png)

## Features

- Sun times, daylight length, seasonal markers and day-of-year details for eight locations
- Computed lunar phase, illumination, moon age and a drawn moon disc
- Sky clock with a scrubber showing the sun's position through the day
- Clickable daylight curve for every day of the year
- Month calendar with moon phases, sunrise and sunset bars and today marker
- Sky diary of full moons, new moons, equinoxes and solstices
- Notes and starred dates, both saved in localStorage
- Export the journal as a text file
- Responsive layout down to 390px, reduced motion support and a global `[hidden]` rule

## Running it

Open `index.html` in a browser. There is no build step and no dependencies to install.

## Files

```
index.html
styles.css
app.js
```

## Tech

Plain HTML, CSS, JavaScript and SVG. Sun and moon maths run locally in the browser.
