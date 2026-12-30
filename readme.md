# barryvanveen.nl 

Source code for blog at [barryvanveen.nl](https://barryvanveen.nl). Static site generated using [Hugo](https://gohugo.io/).

# Requirements

* [Hugo](https://gohugo.io/installation/) `0.173.2`.
* [NodeJS](https://nodejs.org/en) `26`.

## Getting started

* Install npm dependencies with `npm ci`.
* Serve and live-reload with `hugo server`

## Update music

* Copy `.env.example` to `.env` and fill in `LISTENBRAINZ_USERNAME`. The GitHub workflow needs a secret with the same name.
* Run `node scripts/weekly-update.js` to fetch my most played albums from [ListenBrainz](https://listenbrainz.org). This also runs weekly in a GitHub workflow.
