// Cloudflare runs this for the files in music/ only (see wrangler.jsonc). its own file server always sends a whole file, but a music player asks
// for pieces of a song ("Range"): without them iphones don't play, and nobody can jump around in a song.
export default {
  async fetch(request, env) {
    const ask = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || ''), only = request.headers.get('If-Range');
    const plain = new Headers(request.headers); plain.delete('Range'); plain.delete('If-Range');
    const whole = await env.ASSETS.fetch(new Request(request, { headers: plain }));
    if (whole.status !== 200) return whole;   // "you already have it" (304), or no such file (404)
    const head = new Headers(whole.headers); head.set('Accept-Ranges', 'bytes');
    const backwards = ask && ask[1] && ask[2] && +ask[1] > +ask[2];   // nonsense: act like nobody asked
    if (request.method !== 'GET' || !ask || !(ask[1] || ask[2]) || backwards || (only && only !== head.get('ETag'))) return new Response(whole.body, { headers: head });

    const song = await whole.arrayBuffer(), size = song.byteLength;
    const from = ask[1] ? +ask[1] : Math.max(0, size - ask[2]), to = ask[1] && ask[2] ? Math.min(+ask[2], size - 1) : size - 1;
    if (from >= size) { head.set('Content-Range', `bytes */${size}`); head.delete('Content-Length'); return new Response(null, { status: 416, headers: head }); }
    head.set('Content-Range', `bytes ${from}-${to}/${size}`); head.set('Content-Length', String(to - from + 1));
    return new Response(new Uint8Array(song, from, to - from + 1), { status: 206, headers: head });
  },
};
