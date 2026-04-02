/**
 * ♥ ILoveMovies — Complete Seeder
 * Fetches Movies + Web Series + Anime from TMDB
 * ===============================================
 *
 * STEP 1: Get FREE TMDB API key
 *   → https://www.themoviedb.org → Join → Settings → API → Create → Developer
 *   → Copy "API Key (v3 auth)"
 *
 * STEP 2: Paste your key below (line 22)
 *
 * STEP 3: Run one of:
 *   node seed.js              → All content, 300 each (~25 min)
 *   node seed.js --fast       → 100 each (~5 min)
 *   node seed.js --movies     → Only movies
 *   node seed.js --series     → Only web series
 *   node seed.js --anime      → Only anime
 */

const mongoose = require('mongoose');
require('dotenv').config();

// ╔═══════════════════════════════════════════╗
// ║  PASTE YOUR FREE TMDB API KEY HERE       ║
const TMDB_KEY = '9a363040259841188cee8ca15bbdd6ab';
// ╚═══════════════════════════════════════════╝

const COUNTRY   = 'IN'; // IN=India US=USA GB=UK
const args      = process.argv.slice(2);
const FAST      = args.includes('--fast');
const ONLY_MOV  = args.includes('--movies');
const ONLY_SER  = args.includes('--series');
const ONLY_ANI  = args.includes('--anime');
const ALL       = !ONLY_MOV && !ONLY_SER && !ONLY_ANI;
const PER_TYPE  = FAST ? 100 : 300;

// ── Schema ───────────────────────────────────────────────────────────────────
const providerSchema = new mongoose.Schema(
  { name:String, url:String, logo:String, type:String },
  { _id:false }
);
const Content = mongoose.models.Movie || mongoose.model('Movie', new mongoose.Schema({
  title:String, description:String, genre:String,
  contentType:{ type:String, enum:['movie','series','anime'], default:'movie' },
  totalSeasons:{ type:Number, default:null },
  totalEpisodes:{ type:Number, default:null },
  status:{ type:String, default:'' },
  poster:String, backdrop:{ type:String, default:'' },
  videoUrl:{ type:String, default:'' },
  trailerKey:{ type:String, default:'' },
  watchProviders:{ type:[providerSchema], default:[] },
  year:Number, rating:Number, duration:String,
  cast:[String], director:String,
  featured:{ type:Boolean, default:false },
  tmdbId:Number, language:{ type:String, default:'en' },
}));

// ── TMDB genre maps ───────────────────────────────────────────────────────────
const MOVIE_GENRES = {
  28:'Action',12:'Action',16:'Animation',35:'Comedy',80:'Thriller',
  99:'Documentary',18:'Drama',10751:'Family',14:'Fantasy',36:'History',
  27:'Horror',10402:'Music',9648:'Mystery',10749:'Romance',878:'Sci-Fi',
  10770:'Drama',53:'Thriller',10752:'Action',37:'Action',
};
const TV_GENRES = {
  10759:'Action',16:'Animation',35:'Comedy',80:'Thriller',99:'Documentary',
  18:'Drama',10751:'Family',10762:'Family',14:'Fantasy',27:'Horror',
  9648:'Mystery',10749:'Romance',10765:'Sci-Fi',10766:'Drama',10767:'Documentary',
  10768:'Action',37:'Action',
};

// Public domain free videos
const FREE_VIDEOS = {
  'Nosferatu':            'https://archive.org/embed/Nosferatu_201312',
  'Metropolis':           'https://archive.org/embed/Metropolis_1927',
  'The General':          'https://archive.org/embed/TheGeneral_201510',
  'Modern Times':         'https://archive.org/embed/ModernTimes_201504',
  'The Kid':              'https://archive.org/embed/TheKid_201504',
  'Duck Soup':            'https://archive.org/embed/DuckSoup1933',
  'M':                    'https://archive.org/embed/m.-1931',
  'Night of the Living Dead':'https://archive.org/embed/night_of_the_living_dead',
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function tmdb(path, retries=3) {
  const sep = path.includes('?') ? '&' : '?';
  const url = `https://api.themoviedb.org/3${path}${sep}api_key=${TMDB_KEY}&language=en-US`;
  for (let i=0; i<retries; i++) {
    try {
      const res = await fetch(url);
      if (res.status===429) { await sleep(3000); continue; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch(e) {
      if (i===retries-1) return null;
      await sleep(1000);
    }
  }
  return null;
}

async function getMovieDetails(id) {
  try {
    const [detail, videos, providers] = await Promise.all([
      tmdb(`/movie/${id}?append_to_response=credits`),
      tmdb(`/movie/${id}/videos`),
      tmdb(`/movie/${id}/watch/providers`),
    ]);
    if (!detail) return {};

    const trailer = videos?.results?.find(v=>v.type==='Trailer'&&v.site==='YouTube'&&v.official)
                 || videos?.results?.find(v=>v.type==='Trailer'&&v.site==='YouTube')
                 || videos?.results?.find(v=>v.site==='YouTube');

    const countryData = providers?.results?.[COUNTRY];
    const jwUrl = countryData?.link || '';
    const watchProviders = [];
    const addP = (list,type) => {
      if (!list) return;
      list.forEach(p => {
        if (!watchProviders.find(x=>x.name===p.provider_name)) {
          watchProviders.push({ name:p.provider_name, url:jwUrl, logo:`https://image.tmdb.org/t/p/original${p.logo_path}`, type });
        }
      });
    };
    addP(countryData?.flatrate,'flatrate');
    addP(countryData?.free,'free');
    addP(countryData?.rent,'rent');
    addP(countryData?.buy,'buy');

    return {
      trailerKey:     trailer?.key||'',
      watchProviders,
      cast:           detail.credits?.cast?.slice(0,5).map(c=>c.name)||[],
      director:       detail.credits?.crew?.find(c=>c.job==='Director')?.name||'',
      duration:       detail.runtime ? `${Math.floor(detail.runtime/60)}h ${detail.runtime%60}m` : '',
      genre:          detail.genres?.[0]?.name||null,
      backdrop:       detail.backdrop_path ? `https://image.tmdb.org/t/p/w1280${detail.backdrop_path}` : '',
    };
  } catch { return {}; }
}

async function getTVDetails(id) {
  try {
    const [detail, videos, providers, credits] = await Promise.all([
      tmdb(`/tv/${id}?append_to_response=aggregate_credits`),
      tmdb(`/tv/${id}/videos`),
      tmdb(`/tv/${id}/watch/providers`),
      tmdb(`/tv/${id}/credits`),
    ]);
    if (!detail) return {};

    const trailer = videos?.results?.find(v=>v.type==='Trailer'&&v.site==='YouTube'&&v.official)
                 || videos?.results?.find(v=>v.type==='Trailer'&&v.site==='YouTube')
                 || videos?.results?.find(v=>v.site==='YouTube');

    const countryData = providers?.results?.[COUNTRY];
    const jwUrl = countryData?.link || '';
    const watchProviders = [];
    const addP = (list,type) => {
      if (!list) return;
      list.forEach(p => {
        if (!watchProviders.find(x=>x.name===p.provider_name)) {
          watchProviders.push({ name:p.provider_name, url:jwUrl, logo:`https://image.tmdb.org/t/p/original${p.logo_path}`, type });
        }
      });
    };
    addP(countryData?.flatrate,'flatrate');
    addP(countryData?.free,'free');
    addP(countryData?.rent,'rent');
    addP(countryData?.buy,'buy');

    const cast = (credits?.cast||detail.aggregate_credits?.cast||[]).slice(0,5).map(c=>c.name);
    const creator = detail.created_by?.[0]?.name || '';
    const episodeRuntime = detail.episode_run_time?.[0];

    return {
      trailerKey:     trailer?.key||'',
      watchProviders,
      cast,
      director:       creator,
      duration:       episodeRuntime ? `${episodeRuntime}m/ep` : '',
      genre:          detail.genres?.[0]?.name||null,
      backdrop:       detail.backdrop_path ? `https://image.tmdb.org/t/p/w1280${detail.backdrop_path}` : '',
      totalSeasons:   detail.number_of_seasons||null,
      totalEpisodes:  detail.number_of_episodes||null,
      status:         detail.status||'',
      language:       detail.original_language||'en',
    };
  } catch { return {}; }
}

// ── Collect raw list from multiple pages ──────────────────────────────────────
async function collectRaw(paths, target, type='movie') {
  const seen = new Set();
  const raw  = [];
  const pages = Math.ceil(target/20)+5;

  for (const path of paths) {
    for (let page=1; page<=pages; page++) {
      const sep  = path.includes('?') ? '&' : '?';
      const data = await tmdb(`${path}${sep}page=${page}`);
      if (!data?.results) continue;
      for (const m of data.results) {
        const id    = m.id;
        const title = m.title || m.name;
        const poster= m.poster_path;
        const overview = m.overview;
        if (!seen.has(id) && poster && overview && title) {
          seen.add(id);
          raw.push(m);
        }
      }
      await sleep(260);
      if (raw.length >= target*1.5) break;
    }
    if (raw.length >= target*1.5) break;
  }
  return raw.slice(0, target);
}

// ── Process and insert a batch ────────────────────────────────────────────────
async function processBatch(raw, contentType, featuredMax, startFeatured=0) {
  const results  = [];
  let featured   = startFeatured;

  for (let i=0; i<raw.length; i++) {
    const m = raw[i];
    const isTV = contentType==='series'||contentType==='anime';

    const details = isTV
      ? await getTVDetails(m.id)
      : await getMovieDetails(m.id);
    await sleep(260);

    const title   = m.title || m.name || '';
    const date    = m.release_date || m.first_air_date || '';
    const year    = date ? parseInt(date) : null;
    const rating  = parseFloat((m.vote_average||0).toFixed(1));
    const genreIds= m.genre_ids||[];
    const genreMap= isTV ? TV_GENRES : MOVIE_GENRES;
    const genre   = details.genre || genreMap[genreIds[0]] || 'Drama';
    const isFeat  = featured < featuredMax && rating >= 7.5 && (m.vote_count||0) > 1000;
    if (isFeat) featured++;

    results.push({
      title,
      description:    m.overview,
      genre:          genre,
      contentType:    contentType,
      totalSeasons:   details.totalSeasons||null,
      totalEpisodes:  details.totalEpisodes||null,
      status:         details.status||'',
      poster:         `https://image.tmdb.org/t/p/w500${m.poster_path}`,
      backdrop:       details.backdrop||'',
      videoUrl:       FREE_VIDEOS[title]||'',
      trailerKey:     details.trailerKey||'',
      watchProviders: details.watchProviders||[],
      year,
      rating,
      duration:       details.duration||'',
      cast:           details.cast||[],
      director:       details.director||'',
      featured:       isFeat,
      tmdbId:         m.id,
      language:       details.language||m.original_language||'en',
    });

    // Progress
    const pct = Math.round((i+1)/raw.length*100);
    const bar = '█'.repeat(Math.floor(pct/5))+'░'.repeat(20-Math.floor(pct/5));
    process.stdout.write(`  [${bar}] ${pct}% (${i+1}/${raw.length}) — ${title.slice(0,30)}    \r`);
  }

  return { results, featuredCount: featured };
}

// ── MAIN ─────────────────────────────────────────────────────────────────────
async function seed() {
  console.clear();
  console.log('♥  ILoveMovies — Complete Content Seeder');
  console.log('==========================================');

  if (TMDB_KEY==='YOUR_TMDB_API_KEY') {
    console.log('\n❌ Add your TMDB API key first!\n');
    console.log('Get it FREE:');
    console.log('  1. https://www.themoviedb.org → Join free');
    console.log('  2. Settings → API → Create → Developer');
    console.log('  3. Copy "API Key (v3 auth)"');
    console.log('  4. Paste in seed.js line 22\n');
    process.exit(1);
  }

  const types = [];
  if (ALL||ONLY_MOV) types.push('movie');
  if (ALL||ONLY_SER) types.push('series');
  if (ALL||ONLY_ANI) types.push('anime');

  console.log(`\n📋 Fetching: ${types.join(', ')}`);
  console.log(`🎯 Per type: ${PER_TYPE} items`);
  console.log(`🌏 Country:  ${COUNTRY}\n`);

  // Test key
  console.log('🔑 Testing API key...');
  const test = await tmdb('/movie/popular?page=1');
  if (!test) { console.error('❌ Invalid API key or no internet.'); process.exit(1); }
  console.log('✅ API key valid!\n');

  // Connect MongoDB
  console.log('🔌 Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS:10000, family:4 });
  console.log('✅ Connected!\n');

  const allResults = [];
  const startTime  = Date.now();

  // ── MOVIES ────────────────────────────────────────────────────────────────
  if (ALL||ONLY_MOV) {
    console.log(`\n🎬 MOVIES — Collecting ${PER_TYPE} movies...`);
    const movieSources = [
      '/movie/popular', '/movie/top_rated', '/movie/now_playing',
      '/discover/movie?with_genres=28&sort_by=popularity.desc',
      '/discover/movie?with_genres=18&sort_by=vote_average.desc&vote_count.gte=500',
      '/discover/movie?with_genres=35&sort_by=popularity.desc',
      '/discover/movie?with_genres=27&sort_by=popularity.desc',
      '/discover/movie?with_genres=878&sort_by=popularity.desc',
      '/discover/movie?with_genres=53&sort_by=popularity.desc',
      '/discover/movie?with_genres=16&sort_by=popularity.desc',
      '/discover/movie?with_genres=10749&sort_by=popularity.desc',
      '/discover/movie?with_genres=99&sort_by=popularity.desc',
    ];
    const rawMovies = await collectRaw(movieSources, PER_TYPE, 'movie');
    console.log(`✅ Collected ${rawMovies.length} movies\n`);
    console.log('⏳ Fetching details (trailers, streaming, cast)...');
    const { results } = await processBatch(rawMovies, 'movie', 10);
    allResults.push(...results);
    console.log(`\n✅ Processed ${results.length} movies`);
  }

  // ── WEB SERIES ────────────────────────────────────────────────────────────
  if (ALL||ONLY_SER) {
    console.log(`\n\n📺 WEB SERIES — Collecting ${PER_TYPE} series...`);
    const seriesSources = [
      '/tv/popular', '/tv/top_rated', '/tv/on_the_air',
      '/discover/tv?with_genres=18&sort_by=vote_average.desc&vote_count.gte=200',
      '/discover/tv?with_genres=10759&sort_by=popularity.desc',
      '/discover/tv?with_genres=35&sort_by=popularity.desc',
      '/discover/tv?with_genres=80&sort_by=popularity.desc',
      '/discover/tv?with_genres=9648&sort_by=popularity.desc',
      '/discover/tv?with_genres=10765&sort_by=popularity.desc',
      '/discover/tv?with_genres=27&sort_by=popularity.desc',
      '/discover/tv?sort_by=vote_average.desc&vote_count.gte=500',
    ];
    const rawSeries = await collectRaw(seriesSources, PER_TYPE, 'series');
    console.log(`✅ Collected ${rawSeries.length} series\n`);
    console.log('⏳ Fetching details (trailers, streaming, seasons)...');
    const { results } = await processBatch(rawSeries, 'series', 10);
    allResults.push(...results);
    console.log(`\n✅ Processed ${results.length} series`);
  }

  // ── ANIME ────────────────────────────────────────────────────────────────
  if (ALL||ONLY_ANI) {
    console.log(`\n\n🎌 ANIME — Collecting ${PER_TYPE} anime...`);
    const animeSources = [
      // TV anime (genre=16 animation, Japanese)
      '/discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc',
      '/discover/tv?with_genres=16&with_original_language=ja&sort_by=vote_average.desc&vote_count.gte=100',
      '/discover/tv?with_keywords=210024&sort_by=popularity.desc', // keyword: anime
      '/discover/tv?with_genres=16&with_original_language=ja&sort_by=first_air_date.desc',
      // Movie anime
      '/discover/movie?with_genres=16&with_original_language=ja&sort_by=popularity.desc',
      '/discover/movie?with_genres=16&with_original_language=ja&sort_by=vote_average.desc&vote_count.gte=100',
    ];
    const rawAnime = await collectRaw(animeSources, PER_TYPE, 'anime');
    // Filter to likely anime (Japanese language or animation genre)
    const filteredAnime = rawAnime.filter(m =>
      m.original_language==='ja' || (m.genre_ids||[]).includes(16)
    );
    console.log(`✅ Collected ${filteredAnime.length} anime\n`);
    console.log('⏳ Fetching details (trailers, streaming, episodes)...');
    const { results } = await processBatch(filteredAnime, 'anime', 10);
    allResults.push(...results);
    console.log(`\n✅ Processed ${results.length} anime`);
  }

  // ── Save to database ──────────────────────────────────────────────────────
  console.log('\n\n🗑️  Clearing old content...');
  if (ALL) {
    await Content.deleteMany({});
  } else {
    // Only clear the types we're inserting
    const typesToClear = [];
    if (ONLY_MOV) typesToClear.push('movie');
    if (ONLY_SER) typesToClear.push('series');
    if (ONLY_ANI) typesToClear.push('anime');
    await Content.deleteMany({ contentType: { $in: typesToClear } });
  }

  console.log('💾 Saving to database in batches...');
  const BATCH = 100;
  for (let i=0; i<allResults.length; i+=BATCH) {
    await Content.insertMany(allResults.slice(i, i+BATCH));
    process.stdout.write(`  Saved ${Math.min(i+BATCH, allResults.length)}/${allResults.length}\r`);
  }

  // ── Final stats ────────────────────────────────────────────────────────────
  const total   = await Content.countDocuments();
  const movies  = await Content.countDocuments({ contentType:'movie' });
  const series  = await Content.countDocuments({ contentType:'series' });
  const anime   = await Content.countDocuments({ contentType:'anime' });
  const trailers= allResults.filter(m=>m.trailerKey).length;
  const stream  = allResults.filter(m=>m.watchProviders?.length>0).length;
  const elapsed = Math.round((Date.now()-startTime)/1000);

  console.log('\n\n✅ DATABASE SEEDED SUCCESSFULLY!\n');
  console.log('📊 Content Summary:');
  console.log(`   🎬 Movies:         ${movies}`);
  console.log(`   📺 Web Series:     ${series}`);
  console.log(`   🎌 Anime:          ${anime}`);
  console.log(`   ─────────────────────`);
  console.log(`   📦 Total:          ${total}`);
  console.log(`   📹 With trailer:   ${trailers}`);
  console.log(`   📡 With streaming: ${stream}`);
  console.log(`   ⏱  Time taken:     ${Math.floor(elapsed/60)}m ${elapsed%60}s`);
  console.log('\n==========================================');
  console.log('🚀 Open http://localhost:5173\n');
  process.exit(0);
}

seed().catch(err => {
  console.error('\n❌ Error:', err.message);
  process.exit(1);
});