/*
  Cloudflare Worker: пересылает ответы гостей с сайта-приглашения в Telegram.

  Как подключить:
  1. В Telegram у @BotFather создайте бота (/newbot) и скопируйте токен.
  2. Иван и/или Анастасия пишут этому боту /start (иначе бот не сможет им писать).
  3. Узнайте их chat id: например, напишите @userinfobot, он пришлёт число «Id».
  4. Cloudflare → Workers → Create → вставьте этот код → Deploy.
  5. Settings → Variables and Secrets:
       BOT_TOKEN       токен бота (как Secret)
       CHAT_ID         chat id; несколько через запятую, например 123456,789012
       ALLOWED_ORIGIN  (необязательно) адрес сайта без слэша на конце, например https://ivan-anastasia.pages.dev
                       Тогда отправлять ответы сможет только сам сайт.
  6. Адрес воркера (https://....workers.dev) вставьте в index.html в CONFIG.RSVP_URL.
*/
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').replace(/\/+$/, '');
    const cors = {
      'Access-Control-Allow-Origin': allowed || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin'
    };
    const reply = (body, status) => new Response(body, { status, headers: cors });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply('Method not allowed', 405);
    if (allowed && origin !== allowed) return reply('Forbidden', 403);
    if (!env.BOT_TOKEN || !env.CHAT_ID) return reply('BOT_TOKEN or CHAT_ID is not set', 500);

    let data;
    try { data = await request.json(); } catch (e) { return reply('Bad JSON', 400); }
    // Скрытое поле анкеты заполняют только боты: отвечаем «ок», но ничего не пересылаем.
    if (data && data.website) return reply('ok', 200);
    const text = String((data && data.text) || '').trim().slice(0, 3500);
    if (!text) return reply('Empty message', 400);

    const ids = String(env.CHAT_ID).split(',').map(s => s.trim()).filter(Boolean);
    const results = await Promise.all(ids.map(id =>
      fetch('https://api.telegram.org/bot' + env.BOT_TOKEN + '/sendMessage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: id, text, disable_web_page_preview: true })
      }).then(r => r.ok).catch(() => false)
    ));
    return results.some(Boolean) ? reply('ok', 200) : reply('Telegram error', 502);
  }
};
