/**
 * Run this first to diagnose the issue:
 * node diagnose.js
 */
const https = require('https');

const TMDB_KEY = '9a363040259841188cee8ca15bbdd6ab';

console.log('🔍 Testing connection to TMDB...\n');

const url = `https://api.themoviedb.org/3/movie/popular?api_key=${TMDB_KEY}&page=1`;

https.get(url, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    try {
      const json = JSON.parse(data);
      if (json.results && json.results.length > 0) {
        console.log('✅ API KEY WORKS!');
        console.log(`✅ Internet connection: OK`);
        console.log(`✅ Got ${json.results.length} movies`);
        console.log(`✅ First movie: ${json.results[0].title}`);
        console.log('\n→ Your seed.js should work. Try: node seed.js --fast');
      } else if (json.status_code === 7) {
        console.log('❌ API Key is INVALID');
        console.log('→ Get a new key at https://www.themoviedb.org → Settings → API');
      } else {
        console.log('❌ Unexpected response:', JSON.stringify(json).slice(0, 200));
      }
    } catch (e) {
      console.log('❌ Could not parse response:', data.slice(0, 200));
    }
  });
}).on('error', (err) => {
  console.log('❌ Network Error:', err.message);
  console.log('\nPossible causes:');
  console.log('  1. No internet connection');
  console.log('  2. Firewall blocking the request');
  console.log('  3. VPN or proxy issue');
  console.log('\nTry: Open https://api.themoviedb.org/3/movie/popular?api_key=' + TMDB_KEY + ' in your browser');
});