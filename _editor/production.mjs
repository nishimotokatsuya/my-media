// Use this entry point on Cloudflare. The dashboard secret stays outside the code.
import editor from './worker.mjs'
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 32 ||
        url.protocol !== 'https:' || url.hostname !== 'ryouikuscope.com') {
      return new Response(null, {status:404, headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}})
    }
    return editor.fetch(request,env,ctx)
  }
}
