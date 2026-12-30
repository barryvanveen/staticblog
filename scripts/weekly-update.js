#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

/**
 * Weekly update script
 * - Fetches my recent listens from the ListenBrainz API
 * - Stores the most played albums (last 30 days) and artists (last 6 months) in assets/music-data.json
 * - Stores the album covers in assets/album-covers
 *
 * The albums and artists are counted here instead of using the ListenBrainz statistics,
 * because those are not always available. No API key is needed.
 *
 * Environment variables required (locally these are read from .env):
 * - LISTENBRAINZ_USERNAME
 */

const ENV_FILE = path.join(__dirname, '../.env');
if (fs.existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const USERNAME = process.env.LISTENBRAINZ_USERNAME;
const ALBUM_DAYS = 30;
const ALBUM_COUNT = 5;
const ARTIST_DAYS = 182;
const ARTIST_COUNT = 3;
const MAX_DAYS_WITHOUT_LISTENS = 7;

const PAGE_SIZE = 1000;
const MAX_PAGES = 20;
const TIMEOUT_MS = 20000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 3000;

const DATA_FILE = path.join(__dirname, '../assets/music-data.json');
const COVERS_DIR = path.join(__dirname, '../assets/album-covers');

// Both ListenBrainz and archive.org are sometimes slow or unreachable for a moment
async function fetchWithRetry(url) {
  // Don't log the full url, it can contain the username
  const { hostname } = new URL(url);

  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      const reason = error.cause?.code ?? error.message;
      console.warn(`- Attempt ${attempt} failed (${reason}): ${hostname}`);
      if (attempt === MAX_ATTEMPTS) {
        throw new Error(`Could not fetch data from ${hostname}: ${reason}`);
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

function daysAgo(days) {
  return Math.floor(Date.now() / 1000) - days * 24 * 60 * 60;
}

async function fetchListens(days) {
  const oldest = daysAgo(days);
  const listens = [];
  let maxTs = daysAgo(0);

  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `https://api.listenbrainz.org/1/user/${encodeURIComponent(USERNAME)}/listens?count=${PAGE_SIZE}&max_ts=${maxTs}`;

    // Listens are sorted from new to old
    const batch = JSON.parse(await fetchWithRetry(url)).payload.listens;
    const recent = batch.filter((listen) => listen.listened_at >= oldest);
    listens.push(...recent);

    if (batch.length === 0 || recent.length < batch.length) {
      return listens;
    }
    maxTs = batch.at(-1).listened_at;
  }

  throw new Error(`More than ${MAX_PAGES * PAGE_SIZE} listens in ${days} days, this can't be right`);
}

function mostCommon(values) {
  const counts = new Map();
  for (const value of values.filter(Boolean)) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// Covers are stored on archive.org as mbid-<release id>/mbid-<release id>-<image id>_thumb250.jpg
function getCoverId(mapping) {
  return mapping?.caa_release_mbid && mapping.caa_id ? `${mapping.caa_release_mbid}-${mapping.caa_id}` : null;
}

// Single tracks can be matched to the wrong release, so most plays need to agree on the cover
function getAlbumCoverId(tracks) {
  const coverIds = tracks.map((track) => getCoverId(track.mbid_mapping));
  const coverId = mostCommon(coverIds);
  return coverIds.filter((id) => id === coverId).length >= tracks.length / 2 ? coverId : null;
}

function getCoverUrl(coverId) {
  const releaseId = coverId.slice(0, coverId.lastIndexOf('-'));
  return `https://archive.org/download/mbid-${releaseId}/mbid-${coverId}_thumb250.jpg`;
}

function getTopAlbums(listens) {
  // Group by title only: the artist can differ per track, for example on classical albums
  const albums = Map.groupBy(
    listens.map((listen) => listen.track_metadata).filter((track) => track.release_name),
    (track) => track.release_name.toLowerCase()
  );

  return [...albums.values()]
    .sort((a, b) => b.length - a.length)
    .slice(0, ALBUM_COUNT)
    .map((tracks) => ({
      artist: mostCommon(tracks.map((track) => track.artist_name)),
      name: mostCommon(tracks.map((track) => track.release_name)),
      playcount: tracks.length,
      coverId: getAlbumCoverId(tracks),
    }));
}

function getTopArtists(listens) {
  const artists = Map.groupBy(
    listens.map((listen) => listen.track_metadata.artist_name).filter(Boolean),
    (name) => name.toLowerCase()
  );

  return [...artists.values()]
    .sort((a, b) => b.length - a.length)
    .slice(0, ARTIST_COUNT)
    .map((names) => ({ name: mostCommon(names), playcount: names.length }));
}

// A missing cover is not a reason to fail, the music page shows a placeholder instead
async function fetchCover(album) {
  if (!album.coverId) {
    console.warn(`- No cover known for ${album.name}`);
    return null;
  }

  const file = path.join(COVERS_DIR, `${album.coverId}.jpg`);
  if (fs.existsSync(file)) {
    return fs.readFileSync(file);
  }

  try {
    return await fetchWithRetry(getCoverUrl(album.coverId));
  } catch {
    return null;
  }
}

async function updateMusic() {
  if (!USERNAME) {
    throw new Error('Missing environment variable LISTENBRAINZ_USERNAME');
  }

  console.log('Fetching listens from ListenBrainz...');
  const listens = await fetchListens(Math.max(ALBUM_DAYS, ARTIST_DAYS));
  const listensSince = (days) => listens.filter((listen) => listen.listened_at >= daysAgo(days));
  const topAlbums = getTopAlbums(listensSince(ALBUM_DAYS));
  const artists = getTopArtists(listensSince(ARTIST_DAYS));
  console.log(`Found ${listens.length} listens`);

  // Listens go from Spotify to Last.fm to ListenBrainz, this detects when one of those connections is broken
  if (listensSince(MAX_DAYS_WITHOUT_LISTENS).length === 0) {
    throw new Error(`No listens in the last ${MAX_DAYS_WITHOUT_LISTENS} days, check if ListenBrainz still receives new listens`);
  }

  if (topAlbums.length < ALBUM_COUNT) {
    throw new Error(`Found ${topAlbums.length} albums instead of ${ALBUM_COUNT}, keeping the existing data`);
  }

  if (artists.length < ARTIST_COUNT) {
    throw new Error(`Found ${artists.length} artists instead of ${ARTIST_COUNT}, keeping the existing data`);
  }

  const covers = await Promise.all(topAlbums.map(fetchCover));

  // Only change files after all data is collected
  fs.rmSync(COVERS_DIR, { recursive: true, force: true });
  fs.mkdirSync(COVERS_DIR, { recursive: true });

  const albums = topAlbums.map(({ coverId, ...album }, index) => {
    if (!covers[index]) {
      return { ...album, cover: null };
    }
    const filename = `${coverId}.jpg`;
    fs.writeFileSync(path.join(COVERS_DIR, filename), covers[index]);
    return { ...album, cover: `album-covers/${filename}` };
  });

  const data = { generatedAt: new Date().toISOString(), albums, artists };
  fs.writeFileSync(DATA_FILE, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`✓ Saved ${albums.length} albums and ${artists.length} artists to ${DATA_FILE}`);
}

updateMusic().catch((error) => {
  console.error('✗ Error during music update:', error.message);
  process.exit(1);
});
