(() => {
'use strict';
const CAO = 1000, THAP = 300;
const $ = (id) => document.getElementById(id);
const num = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 0});
const pct = new Intl.NumberFormat('vi-VN', {style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1});
const fNum = (v) => v === null || v === undefined ? '—' : num.format(v);
const fPct = (v) => v === null || v === undefined ? '—' : pct.format(v);
const fDate = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '—';
const fDay = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '—';
const mkey = (s) => s.slice(3) + s.slice(0, 2);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const link = (href, text) => { const a = el('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
const set = (id, text) => { const e = $(id); if (e) e.textContent = text; };
const row = (cells) => { const tr = el('tr'); for (const [v, cls, lab] of cells) { const td = el('td', cls || ''); if (lab) td.dataset.l = lab; if (v instanceof Node) td.append(v); else td.textContent = v; tr.append(td); } return tr; };

let D = null;                                  // tất cả số đã tính
const S = {month: '', sale: '', sort: 'views', dir: -1, q: '', tag: 'kv'};
// hashtag theo dõi: mặc định video có 1 trong 4 hashtag OPPO của KV
const TAG_KV = ['#oppomientrung', '#oppohue', '#oppoquangtri', '#oppoquangbinh'];
const TAGS = [['kv', '1 trong 4 hashtag OPPO KV'], ['#oppomientrung', '#OPPOMIENTRUNG'], ['#oppohue', '#OPPOHUE'], ['#oppoquangtri', '#OPPOQUANGTRI'], ['#oppoquangbinh', '#OPPOQUANGBINH'], ['#oppohue+#vor17', 'Đủ cả #OPPOHUE + #VOR17 (từ 24/12)'], ['', 'Tất cả video']];
const hasTag = (v, t) => {
  if (!t) return true;
  const tu = (v.tags || '').toLowerCase().split(/[^#\p{L}\p{N}_]+/u);
  return t === 'kv' ? TAG_KV.some((x) => tu.includes(x)) : t.split('+').every((x) => tu.includes(x));
};
const tagName = () => (TAGS.find((x) => x[0] === S.tag) || ['', ''])[1];
let RAW = null;
try { S.sale = localStorage.getItem('kvh_sale') || ''; } catch (e) {}

/* ---------- tính toán (giống trang trên Claude) ---------- */
function build(channels, videos, meta, allVideos) {
  const at = (channels[0] && channels[0].captured_at) || '';
  const today = Date.parse(at.slice(0, 10));
  const months = [...new Set((allVideos || videos).map((v) => v.month))].sort((a, b) => mkey(a).localeCompare(mkey(b)));
  const curM = at.slice(5, 7) + '/' + at.slice(0, 4);   // luôn có tháng hiện tại, kể cả khi chưa có video
  if (at && !months.includes(curM)) months.push(curM);
  // từng video
  const mid = {};
  for (const m of months) { const s = videos.filter((v) => v.month === m).map((v) => v.views).sort((a, b) => a - b); mid[m] = s.length ? s[Math.floor(s.length / 2)] : 0; }
  const rated = videos.map((v) => {
    const age = Math.round((today - Date.parse(v.date)) / 864e5);
    const inter = v.likes + v.comments + v.shares, er = v.views ? inter / v.views : 0, m = mid[v.month];
    const group = v.views > CAO ? 'cao' : v.views < THAP && age >= 2 ? 'thap' : 'giua';
    const a = [];
    if (v.views > CAO) a.push('Video mẫu: xem câu mở và chủ đề để cả team làm theo');
    else if (v.views >= THAP) a.push('Đạt chuẩn 300 view');
    if (m && v.views >= m * 2 && v.views >= 100 && v.views <= CAO) a.push('gấp ' + Math.round(v.views / m) + ' lần mức chung');
    if (age >= 2 && v.views < 100) a.push('Ít view: 3 giây đầu chưa nêu được vấn đề, thử mở bằng câu khách hay hỏi');
    else if (age < 2 && v.views < THAP) a.push('Mới đăng, đợi thêm 1–2 ngày');
    if (v.views >= 100 && er < 0.02) a.push('Ít tương tác: thêm câu hỏi cuối video');
    else if (v.views >= 100 && er >= 0.05) a.push('Tương tác tốt');
    if (v.comments) a.push(v.comments + ' bình luận: trả lời trong 2 giờ');
    if (!v.oppo_tag) a.push('Chưa gắn hashtag OPPO');
    return {...v, inter, er, group, oppo: !!v.oppo_tag, comment: a.join(' · ') || 'Mức trung bình'};
  });
  // từng kênh theo tháng
  const byCh = [];
  for (const month of months) for (const c of channels) {
    const own = rated.filter((v) => v.month === month && v.handle === c.handle);
    const sum = (k) => own.reduce((n, v) => n + (v[k] || 0), 0);
    const found = c.found === true, n = own.length, views = sum('views'), inter = sum('inter');
    const g = {cao: 0, giua: 0, thap: 0}; for (const v of own) g[v.group] += 1;
    const idle = c.last_post ? Math.round((today - Date.parse(c.last_post)) / 864e5) : null;
    const state = c.no_channel ? 'Chưa có kênh' : !found ? 'Không tìm thấy' : n ? 'Có đăng' : 'Không đăng';
    let status, tone = '';
    if (state === 'Chưa có kênh') { status = 'Chưa khai báo kênh TikTok'; tone = 'bad'; }
    else if (state === 'Không tìm thấy') { status = 'TikTok không tìm thấy kênh, kiểm tra lại tên kênh'; tone = 'bad'; }
    else if (!n) { status = S.tag ? 'Chưa có video gắn ' + tagName() + ' tháng này' : 'Chưa đăng video tháng này'; tone = 'bad'; }
    else if (idle !== null && idle >= 5) { status = 'Đã ' + idle + ' ngày chưa đăng'; tone = 'bad'; }
    else if (g.cao) { status = 'Có video trên 1.000 view, giữ cách làm'; tone = 'good'; }
    else if (n >= 3 && g.thap > g.cao + g.giua) status = 'Đa số video dưới 300 view, cần sửa 3 giây đầu';
    else status = 'Đăng đều';
    byCh.push({month, ma: c.ma || '', handle: c.handle || '', name: c.name || c.handle, sale: c.sale || 'Chưa gán Sale', state,
      videos: found ? n : null, views: found ? views : null, likes: found ? sum('likes') : null, comments: found ? sum('comments') : null,
      shares: found ? sum('shares') : null, inter: found ? inter : null, er: found && views ? inter / views : null,
      followers: c.followers, last_post: c.last_post, note: c.note, ...g, status, tone});
  }
  return {channels, rated, byCh, months, at, meta};
}

const inMonth = (arr) => arr.filter((r) => r.month === S.month);
const inSale = (arr) => S.sale ? arr.filter((r) => r.sale === S.sale) : arr;

function summary(rows) {          // rows = byCh của tháng (đã lọc team hoặc chưa)
  const live = rows.filter((r) => r.state !== 'Không tìm thấy' && r.state !== 'Chưa có kênh');
  const sum = (k) => live.reduce((n, r) => n + (r[k] || 0), 0);
  const views = sum('views'), videos = sum('videos'), inter = sum('inter');
  return {readable: live.length, active: live.filter((r) => r.videos > 0).length, silent: live.filter((r) => !r.videos).length,
    missing: rows.filter((r) => r.state === 'Không tìm thấy').length, nochan: rows.filter((r) => r.state === 'Chưa có kênh').length,
    videos, views, er: views ? inter / views : null, avg: videos ? views / videos : null, total: rows.filter((r) => r.state !== 'Chưa có kênh').length};
}

/* ---------- vẽ ---------- */
let render = function () {
  const all = inMonth(D.byCh), mine = inSale(all);
  const vids = inMonth(D.rated), vmine = inSale(vids);
  const A = summary(all), T = summary(mine);
  const countG = (arr) => { const g = {cao: 0, giua: 0, thap: 0}; for (const v of arr) g[v.group] += 1; return g; };
  const gAll = countG(vids), gMine = countG(vmine);
  const [mm, yy] = S.month.split('/').map(Number);
  const daysTotal = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const capM = Number(D.at.slice(5, 7)), capY = Number(D.at.slice(0, 4)), capD = Number(D.at.slice(8, 10));

  set('s-month', S.month); set('s-active', fNum(A.active)); set('s-readable', fNum(A.readable));
  set('s-videos', fNum(A.videos)); set('s-views', fNum(A.views)); set('s-hot', fNum(gAll.cao));
  set('captured', D.at ? D.at.slice(11, 16) + ' ngày ' + fDate(D.at) : '—');
  $('partial').hidden = !(capY === yy && capM === mm && capD < daysTotal);

  // khung team
  $('ket-qua-team').hidden = !S.sale;
  if (S.sale) {
    set('team-name', S.sale); set('t-active', fNum(T.active)); set('t-total', fNum(T.total)); set('t-videos', fNum(T.videos));
    set('t-views', fNum(T.views)); set('t-hot', fNum(gMine.cao)); set('t-nochan', fNum(T.nochan)); set('t-count', fNum(mine.length));
    const order = {bad: 0, '': 1, good: 2};
    const tb = $('team-table'); tb.replaceChildren();
    for (const r of [...mine].sort((a, b) => (order[a.tone] - order[b.tone]) || ((b.views || 0) - (a.views || 0)))) {
      tb.append(row([[r.name, '', 'PG'], [r.handle ? link('https://www.tiktok.com/' + r.handle, r.handle) : '', '', 'Kênh'], [fNum(r.videos), 'n', 'Video'],
        [fNum(r.views), 'n', 'View'], [fPct(r.er), 'n', 'Tương tác'], [fNum(r.cao), 'n', '🔥'], [fNum(r.giua), 'n', '✅'], [fNum(r.thap), 'n', '🧊'],
        [fDate(r.last_post), '', 'Đăng gần nhất'], [r.status, 'st' + (r.tone ? ' ' + r.tone : ''), 'Tình hình']]));
    }
  }

  // 4 ô số
  set('k-views', fNum(T.views)); set('k-avg', fNum(T.avg)); set('k-videos', fNum(T.videos)); set('k-er', fPct(T.er));
  set('k-active', fNum(T.active)); set('k-total', fNum(T.readable));

  // xếp hạng team
  const teams = {};
  for (const r of all) { const t = teams[r.sale] || (teams[r.sale] = []); t.push(r); }
  const trows = Object.entries(teams).map(([sale, rs]) => {
    const s = summary(rs); const untag = vids.filter((v) => v.sale === sale && !v.oppo).length;
    return {sale, ...s, untag};
  }).sort((a, b) => b.views - a.views);
  const max = trows.length ? Math.max(1, trows[0].views) : 1;
  const sb = $('sale-bars'); sb.replaceChildren();
  for (const t of trows) {
    const r = el('div', 'tk-trow' + (t.sale === S.sale ? ' on' : ''));
    const b = el('button', 'tk-pick', t.sale); b.type = 'button'; b.onclick = () => pickSale(t.sale === S.sale ? '' : t.sale, true);
    const track = el('div', 'tk-track'); const bar = el('div', 'tk-bar'); bar.style.width = Math.max(2, t.views / max * 100) + '%'; track.append(bar);
    const sub = el('div', 'tk-tsub');
    sub.append(el('span', '', t.active + '/' + t.total + ' kênh có đăng'), el('span', '', fNum(t.videos) + ' video'), el('span', '', 'tương tác ' + fPct(t.er)));
    if (t.untag) sub.append(el('span', 'bad', t.untag + ' video chưa tag OPPO'));
    r.append(b, track, el('span', 'tk-tval', fNum(t.views) + ' view'), sub); sb.append(r);
  }

  // top 10 view
  const pr = $('pg-rank'); pr.replaceChildren();
  const top = mine.filter((r) => r.views > 0).sort((a, b) => b.views - a.views).slice(0, 10);
  top.forEach((r, i) => {
    const x = el('div', 'tk-prow'); const pn = el('div', 'tk-pn'); pn.append(el('b', '', r.name));
    const sub = el('span'); sub.append(link('https://www.tiktok.com/' + r.handle, r.handle), document.createTextNode(' · ' + r.sale)); pn.append(sub);
    const pv = el('div', 'tk-pv'); pv.append(el('span', '', fNum(r.views)), el('small', '', r.videos + ' video · ' + fPct(r.er)));
    x.append(el('span', 'tk-no', String(i + 1)), pn, pv); pr.append(x);
  });
  if (!top.length) pr.append(el('p', 'tk-note', 'Chưa có video trong tháng này.'));

  // điểm truyền thông, chỉ video OPPO
  const sc = [];
  for (const r of all.filter((x) => x.videos > 0)) {
    const own = vids.filter((v) => v.handle === r.handle && v.oppo);
    if (own.length < 3) continue;
    const views = own.reduce((n, v) => n + v.views, 0), inter = own.reduce((n, v) => n + v.inter, 0);
    sc.push({r, n: own.length, views, avg: views / own.length, er: views ? inter / views : 0});
  }
  const avgs = sc.map((x) => x.avg).sort((a, b) => a - b), midA = avgs.length ? avgs[Math.floor(avgs.length / 2)] : 0;
  for (const x of sc) x.score = Math.round(Math.min(x.n / 15, 1) * 30 + (midA ? Math.min(x.avg / (2 * midA), 1) * 40 : 0) + Math.min(x.er / 0.08, 1) * 30);
  const srk = $('score-rank'); srk.replaceChildren();
  const best = sc.filter((x) => !S.sale || x.r.sale === S.sale).sort((a, b) => b.score - a.score || b.avg - a.avg).slice(0, 10);
  best.forEach((x, i) => {
    const r = el('div', 'tk-srow'); const pn = el('div', 'tk-pn'); pn.append(el('b', '', x.r.name));
    const sub = el('span'); sub.append(link('https://www.tiktok.com/' + x.r.handle, x.r.handle), document.createTextNode(' · ' + x.r.sale)); pn.append(sub);
    const ch = el('div', 'tk-schips');
    ch.append(el('span', '', x.n + ' video OPPO'), el('span', '', fNum(x.views) + ' view'), el('span', '', 'TB ' + fNum(x.avg) + ' view/video'), el('span', '', 'tương tác ' + fPct(x.er)));
    pn.append(ch);
    const s = el('div', 'tk-score'); const meter = el('div', 'tk-meter'); const fill = el('div'); fill.style.width = x.score + '%'; meter.append(fill);
    s.append(el('b', '', String(x.score)), el('small', '', '/100'), meter);
    r.append(el('span', 'tk-no', String(i + 1)), pn, s); srk.append(r);
  });
  if (!best.length) srk.append(el('p', 'tk-note', 'Chưa có PG nào đủ 3 video OPPO trong tháng này.'));

  // video OPPO
  const op = vmine.filter((v) => v.oppo), ot = vmine.filter((v) => !v.oppo);
  const sumv = (a, k) => a.reduce((n, v) => n + v[k], 0);
  set('o-videos', fNum(op.length)); set('o-share', fPct(vmine.length ? op.length / vmine.length : null));
  set('o-avg', fNum(op.length ? sumv(op, 'views') / op.length : null)); set('o-avg-other', fNum(ot.length ? sumv(ot, 'views') / ot.length : null));
  set('o-er', fPct(sumv(op, 'views') ? sumv(op, 'inter') / sumv(op, 'views') : null));
  const gO = countG(op); set('o-cao', fNum(gO.cao)); set('o-giua', fNum(gO.giua)); set('o-thap', fNum(gO.thap));
  const gName = {cao: '🔥 Trên 1.000', giua: '✅ 300–1.000', thap: '🧊 Dưới 300'};
  const ob = $('oppo-table'); ob.replaceChildren();
  for (const v of [...op].sort((a, b) => b.views - a.views)) {
    ob.append(row([[fDay(v.date), '', 'Ngày'], [v.name, '', 'PG'], [v.sale, '', 'Team'], [fNum(v.views), 'n', 'View'], [fNum(v.likes), 'n', 'Tim'],
      [fNum(v.comments), 'n', 'Bình luận'], [fPct(v.er), 'n', 'Tương tác'], [gName[v.group], '', 'Nhóm'], [v.tags, 'w', 'Hashtag'],
      [v.comment, 'w', 'Nhận xét'], [link(v.link, 'Xem ▶'), '', '']]));
  }

  // rà soát: có hashtag tỉnh nhưng thiếu #OPPOMIENTRUNG (đọc từ toàn bộ video, không theo ô Hashtag)
  const TINH = /#oppo(quangtri|quangbinh|hue)(?![a-z0-9_])/, MT = /#oppomientrung(?![a-z0-9_])/;
  const coTinh = inSale(inMonth(RAW ? RAW.v : [])).filter((v) => TINH.test((v.tags || '').toLowerCase()));
  const thieu = coTinh.filter((v) => !MT.test((v.tags || '').toLowerCase())).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const soPG = new Set(thieu.map((v) => v.name)).size;
  $('mt-sum').innerHTML = !coTinh.length ? 'Tháng này chưa có video gắn hashtag tỉnh.' : thieu.length
    ? `<b class="r">${fNum(thieu.length)}</b> / ${fNum(coTinh.length)} video có hashtag tỉnh nhưng <b class="r">thiếu #OPPOMIENTRUNG</b>, của ${soPG} PG. Nhắc các bạn thêm hashtag vào caption.`
    : `<b class="g">Đủ cả</b>: ${fNum(coTinh.length)} video có hashtag tỉnh đều đã gắn #OPPOMIENTRUNG.`;
  $('mt-wrap').hidden = !thieu.length;
  const mb = $('mt-table'); mb.replaceChildren();
  for (const v of thieu) mb.append(row([[fDay(v.date), '', 'Ngày'], [v.name, '', 'PG'], [v.sale, '', 'Team'], [v.tags, 'w', 'Hashtag'], [link(v.link, 'Xem ▶'), '', '']]));

  // chất lượng tất cả video
  set('g-cao', fNum(gMine.cao)); set('g-giua', fNum(gMine.giua)); set('g-thap', fNum(gMine.thap));
  for (const k of ['cao', 'giua', 'thap']) {
    const tb = $('list-' + k); tb.replaceChildren();
    for (const v of vmine.filter((x) => x.group === k).sort((a, b) => k === 'thap' ? a.views - b.views : b.views - a.views)) {
      tb.append(row([[fDay(v.date), '', 'Ngày'], [v.name, '', 'PG'], [fNum(v.views), 'n', 'View'], [fPct(v.er), 'n', 'Tương tác'], [v.comment, 'w', 'Nhận xét'], [link(v.link, 'Xem ▶'), '', '']]));
    }
  }

  // theo tuần
  const wk = (d) => Math.min(4, Math.ceil(Number(d.slice(8, 10)) / 7));
  const W = [1, 2, 3, 4].map((w) => ({w, v: vmine.filter((v) => wk(v.date) === w)}));
  const wMax = Math.max(1, ...W.map((x) => sumv(x.v, 'views')));
  const nowW = capY === yy && capM === mm ? wk(D.at) : 0;
  const range = ['1–7', '8–14', '15–21', '22–' + daysTotal];
  const wc = $('week-cards'); wc.replaceChildren();
  for (const x of W) {
    const views = sumv(x.v, 'views'), inter = sumv(x.v, 'inter'), op = x.v.filter((v) => v.oppo).length;
    const c = el('div', 'tk-wk' + (x.w === nowW ? ' now' : ''));
    const h3 = el('h3', '', 'Tuần ' + x.w + ' · ' + range[x.w - 1] + '/' + String(mm).padStart(2, '0') + ' ');
    if (x.w === nowW) h3.append(el('span', '', '· đang chạy'));
    else if (nowW && x.w > nowW) h3.append(el('span', '', '· chưa tới'));
    const bar = el('div', 'tk-wbar'); const f = el('div'); f.style.width = (views / wMax * 100) + '%'; bar.append(f);
    c.append(h3, el('span', 'tk-big', fNum(views)), el('small', '', 'view'), bar,
      el('small', '', fNum(x.v.length) + ' video · ' + fNum(op) + ' video OPPO'), el('small', '', 'tương tác ' + fPct(views ? inter / views : null)));
    wc.append(c);
  }
  const wtb = $('week-table'); wtb.replaceChildren();
  const pgW = mine.filter((r) => r.state !== 'Chưa có kênh').map((r) => {
    const own = vmine.filter((v) => v.handle === r.handle);
    return {r, ws: [1, 2, 3, 4].map((w) => { const a = own.filter((v) => wk(v.date) === w); return {n: a.length, views: sumv(a, 'views')}; }), tot: sumv(own, 'views'), n: own.length};
  }).sort((a, b) => b.tot - a.tot);
  const wcell = (o) => { const s = el('span'); s.append(document.createTextNode(fNum(o.views))); s.append(el('small', '', o.n + ' video')); return s; };
  for (const x of pgW) {
    wtb.append(row([[x.r.name, '', 'PG'], [x.r.sale, '', 'Team Sale'], ...x.ws.map((o, i) => [wcell(o), 'n', 'Tuần ' + (i + 1)]), [wcell({views: x.tot, n: x.n}), 'n', 'Cả tháng']]));
  }

  drawDaily(vmine, daysTotal);

  // cần xử lý
  set('n-silent', fNum(T.silent)); set('n-missing', fNum(T.missing)); set('n-nochannel', fNum(T.nochan));
  const chips = (id, state) => {
    const ul = $(id); ul.replaceChildren();
    for (const r of mine.filter((x) => x.state === state)) {
      const li = el('li'); li.append(document.createTextNode(r.name + ' '));
      if (r.handle) li.append(link('https://www.tiktok.com/' + r.handle, r.handle)); else li.append(document.createTextNode('· ' + r.sale));
      ul.append(li);
    }
  };
  chips('list-silent', 'Không đăng'); chips('list-missing', 'Không tìm thấy'); chips('list-nochannel', 'Chưa có kênh');

  renderChannels(mine);

  const vb = $('videos-table'); vb.replaceChildren();
  for (const v of [...vmine].sort((a, b) => b.views - a.views)) {
    vb.append(row([[fDay(v.date), '', 'Ngày'], [v.name, '', 'PG'], [v.kind, '', 'Loại'], [fNum(v.views), 'n', 'View'], [fNum(v.likes), 'n', 'Tim'],
      [fNum(v.comments), 'n', 'Bình luận'], [fNum(v.shares), 'n', 'Chia sẻ'], [fNum(v.saves), 'n', 'Lưu'], [link(v.link, 'Xem ▶'), '', '']]));
  }
}

;
function renderChannels(mine) {
  const q = S.q.trim().toLowerCase();
  const rows = mine.filter((r) => !q || (r.name + ' ' + r.handle).toLowerCase().includes(q));
  rows.sort((a, b) => {
    const x = a[S.sort], y = b[S.sort];
    if (x === null || x === undefined || x === '') return y === null || y === undefined || y === '' ? 0 : 1;
    if (y === null || y === undefined || y === '') return -1;
    return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'vi')) * S.dir;
  });
  const pill = {'Có đăng': 'ok', 'Không đăng': 'warn', 'Không tìm thấy': 'bad', 'Chưa có kênh': 'bad'};
  const tb = $('channels-table'); tb.replaceChildren();
  for (const r of rows) {
    tb.append(row([[r.name, '', 'PG'], [r.handle ? link('https://www.tiktok.com/' + r.handle, r.handle) : '', '', 'Kênh'], [r.sale, '', 'Team Sale'],
      [el('span', 'tk-pill ' + pill[r.state], r.state), '', 'Trạng thái'], [fNum(r.videos), 'n', 'Video'], [fNum(r.views), 'n', 'View'], [fNum(r.likes), 'n', 'Tim'],
      [fNum(r.comments), 'n', 'Bình luận'], [fNum(r.shares), 'n', 'Chia sẻ'], [fPct(r.er), 'n', 'Tương tác'], [fNum(r.followers), 'n', 'Follower'],
      [fDate(r.last_post), '', 'Đăng gần nhất'], [r.note || '', 'w', 'Ghi chú']]));
  }
}

function drawDaily(vmine, total) {
  const box = $('daily-chart'); box.replaceChildren();
  const by = new Map(); for (const v of vmine) { const d = Number(v.date.slice(8, 10)); const o = by.get(d) || {n: 0, views: 0}; o.n += 1; o.views += v.views; by.set(d, o); }
  const W = Math.max(box.clientWidth, 280), H = 220, L = 28, R = 4, T = 14, B = 22;
  const mx = Math.max(1, ...[...by.values()].map((o) => o.n)), step = Math.max(1, Math.ceil(mx / 4));
  const yMax = Math.ceil(mx / step) * step, bw = (W - L - R) / total;
  const y = (v) => H - B - v / yMax * (H - T - B);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', '100%'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Số video đăng mỗi ngày');
  const mk = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; svg.append(e); return e; };
  for (let v = 0; v <= yMax; v += step) { mk('line', {x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: '#2a2a2a'}); mk('text', {x: L - 6, y: y(v) + 4, 'text-anchor': 'end', fill: '#a1a1aa', 'font-size': 11}, v); }
  const lab = W < 420 ? 7 : W < 700 ? 5 : 2;
  const tip = el('div', 'tk-tip'); tip.hidden = true; const t1 = el('span'), t2 = el('div'); tip.append(t1, t2);
  for (let d = 1; d <= total; d++) {
    const o = by.get(d) || {n: 0, views: 0}, x = L + (d - 1) * bw;
    const r = mk('rect', {x: x + bw * 0.15, width: bw * 0.7, y: y(o.n), height: Math.max(0, H - B - y(o.n)), rx: 3, fill: o.n >= yMax * 0.6 ? '#fe2c55' : '#25f4ee'});
    const hit = mk('rect', {x, width: bw, y: T, height: H - T - B, fill: 'transparent'});
    const show = (ev) => {
      t1.textContent = String(d).padStart(2, '0') + '/' + S.month; t2.textContent = o.n + ' video · ' + fNum(o.views) + ' view'; tip.hidden = false;
      const b = box.getBoundingClientRect(), cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - b.left;
      tip.style.left = Math.min(Math.max(0, cx + 10), Math.max(0, b.width - tip.offsetWidth)) + 'px'; tip.style.top = '0px';
    };
    hit.addEventListener('pointerenter', show); hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', () => { tip.hidden = true; });
    if (d === 1 || (d - 1) % lab === 0) mk('text', {x: x + bw / 2, y: H - 6, 'text-anchor': 'middle', fill: '#a1a1aa', 'font-size': 11}, d);
    void r;
  }
  box.append(svg, tip);
}

/* ---------- điều khiển ---------- */
function pickSale(s, scroll) {
  S.sale = s; try { localStorage.setItem('kvh_sale', s); } catch (e) {}
  $('chon-sale').value = s; if (s) TAB = 'tong'; render();
  if (scroll && s) $('ket-qua-team').scrollIntoView({behavior: 'smooth', block: 'start'});
}
function fillControls() {
  const ms = $('chon-thang'); ms.replaceChildren(...D.months.map((m) => new Option('Tháng ' + m, m))); ms.value = S.month;
  const names = [...new Set(D.channels.map((c) => c.sale || 'Chưa gán Sale'))].sort((a, b) => a.localeCompare(b, 'vi'));
  if (S.sale && !names.includes(S.sale)) S.sale = '';
  $('chon-sale').replaceChildren(new Option('Cả khu vực', ''), ...names.map((n) => new Option(n, n))); $('chon-sale').value = S.sale;
}
async function load(again) {
  const t = '?t=' + Date.now();
  const [c, v, m] = await Promise.all(['data/channels.json', 'data/videos.json', 'data/meta.json'].map((p) => fetch(p + t, {cache: 'no-store'}).then((r) => r.ok ? r.json() : null).catch(() => null)));
  if (!c || !v) { set('captured', 'chưa tải được số, thử bấm tải lại'); return; }
  RAW = {c, v, m};
  const keep = S.month;
  D = build(c, v.filter((x) => hasTag(x, S.tag)), m, v);
  S.month = keep && D.months.includes(keep) ? keep : D.months[D.months.length - 1];
  fillControls(); render();
  const dt = $('do-tin-cay');
  if (m) dt.textContent = 'Độ tin cậy lần đọc ' + fDate(D.at) + ': tính ' + m.tong_kenh + ' kênh của PG đang làm, đọc được ' + m.kenh_doc_duoc + '/' + m.tong_kenh + ' kênh (' + String(m.ti_le_kenh).replace('.', ',') + '%). '
    + (m.video_view_giam ? 'Có ' + m.video_view_giam + ' video bị giảm view so với lần đọc trước.' : 'Không video nào bị giảm view so với lần đọc trước.');
  if (again) { $('reload-msg').hidden = false; setTimeout(() => { $('reload-msg').hidden = true; }, 3000); }
}

$('chon-thang').addEventListener('change', (e) => { S.month = e.target.value; render(); });
$('chon-tag').replaceChildren(...TAGS.map(([v, t]) => new Option(t, v))); $('chon-tag').value = S.tag;
$('chon-tag').addEventListener('change', (e) => {
  S.tag = e.target.value; if (!RAW) return;
  D = build(RAW.c, RAW.v.filter((x) => hasTag(x, S.tag)), RAW.m, RAW.v); render();
});
$('chon-sale').addEventListener('change', (e) => pickSale(e.target.value, true));
$('nut-tai-lai').addEventListener('click', async (e) => { e.target.disabled = true; await load(true); e.target.disabled = false; });
$('tim-kenh').addEventListener('input', (e) => { S.q = e.target.value; renderChannels(inSale(inMonth(D.byCh))); });
for (const th of document.querySelectorAll('.tk-channels th[data-sort]')) th.querySelector('button').addEventListener('click', () => {
  const k = th.dataset.sort;
  if (S.sort === k) S.dir = -S.dir; else { S.sort = k; S.dir = ['name', 'handle', 'state', 'sale'].includes(k) ? 1 : -1; }
  for (const o of document.querySelectorAll('.tk-channels th[data-sort]')) o.removeAttribute('aria-sort');
  th.setAttribute('aria-sort', S.dir > 0 ? 'ascending' : 'descending');
  renderChannels(inSale(inMonth(D.byCh)));
});
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => D && drawDaily(inSale(inMonth(D.rated)), new Date(Date.UTC(+S.month.slice(3), +S.month.slice(0, 2), 0)).getUTCDate()), 200); });
/* thẻ (tab): mỗi lần chỉ hiện một phần trang */
let TAB = (location.hash || '').slice(1);
function showTab(t, push) {
  const ok = ['tong', 'v20', 'vor', 'bv', 'dd', 'top', 'oppo', 'nd', 'dx', 'chat', 'ds'];
  if (!ok.includes(t)) t = 'tong';
  TAB = t;
  for (const s of document.querySelectorAll('[data-tab]')) s.hidden = s.dataset.tab !== t || (s.id === 'ket-qua-team' && !S.sale);
  for (const b of document.querySelectorAll('.tk-nav button')) b.classList.toggle('on', b.dataset.go === t);
  if (push) { history.replaceState(null, '', '#' + t); $('the-trang').scrollIntoView({block: 'start'}); }
  if (t === 'chat' && D) drawDaily(inSale(inMonth(D.rated)), new Date(Date.UTC(+S.month.slice(3), +S.month.slice(0, 2), 0)).getUTCDate());
}
for (const b of document.querySelectorAll('.tk-nav button')) b.addEventListener('click', () => showTab(b.dataset.go, true));
/* Nội dung kênh: giữ, dọn nội dung, lộn xộn hay chưa đánh giá, theo team Sale */
let NDD = null;
const ND = [['giu', 'Giữ kênh'], ['don', 'Giữ, dọn nội dung'], ['lon', 'Nội dung lộn xộn'], ['chua', 'Chưa đánh giá']];
const ND_ORDER = {lon: 0, don: 1, chua: 2, giu: 3};
const ND_PILL = {giu: 'ok', don: 'warn', lon: 'bad', chua: 'mute'};
const ND_MIX = [['oppo', 'Nội dung OPPO'], ['canhan', 'Cá nhân, trend'], ['trong', 'Không có chữ'], ['cuahang', 'Cửa hàng chung'], ['doithu', 'Hãng khác']];
const ndCount = (rows) => { const g = {total: rows.length, giu: 0, don: 0, lon: 0, chua: 0}; for (const r of rows) g[r.group] += 1; return g; };
function renderND() {
  const list = $('nd-list'), sales = $('nd-sales');
  if (!list || !sales) return;
  list.replaceChildren(); sales.replaceChildren();
  if (!NDD) { list.append(el('p', 'tk-note', 'Chưa tải được dữ liệu nội dung kênh, thử bấm tải lại.')); return; }
  const all = NDD.kenh, mine = S.sale ? all.filter((r) => r.sale === S.sale) : all;
  const c = ndCount(mine);
  set('nd-scope', S.sale ? 'Team ' + S.sale : 'Cả khu vực');
  for (const k of ['total', 'giu', 'don', 'lon', 'chua']) set('nd-' + k, fNum(c[k]));
  set('nd-tu', fDate(NDD.tu)); set('nd-den', fDate(NDD.den));
  if (!S.sale) {
    const by = new Map();
    for (const r of all) { const a = by.get(r.sale) || []; a.push(r); by.set(r.sale, a); }
    const rows = [...by.entries()].map(([s, a]) => ({sale: s, ...ndCount(a)})).sort((a, b) => b.total - a.total);
    const max = Math.max(1, ...rows.map((r) => r.total));
    for (const r of rows) {
      const line = el('div', 'tk-ndsale');
      const b = el('button', 'tk-pick', r.sale); b.type = 'button'; b.onclick = () => pickSale(r.sale, false);
      const wrap = el('div'); const bar = el('div', 'tk-ndbar'); bar.style.width = (r.total / max * 100) + '%';
      for (const [k, lab] of ND) if (r[k]) { const s = el('span', 'k-' + k, String(r[k])); s.style.flexGrow = r[k]; s.setAttribute('aria-label', lab + ': ' + r[k]); bar.append(s); }
      wrap.append(bar);
      line.append(b, wrap, el('span', 'tk-tval', r.total + ' kênh')); sales.append(line);
    }
  }
  const rows = [...mine].sort((a, b) => ND_ORDER[a.group] - ND_ORDER[b.group] || (a.oppo_share ?? 2) - (b.oppo_share ?? 2));
  for (const r of rows) {
    const line = el('div', 'tk-ndrow');
    const pn = el('div', 'tk-pn'); pn.append(el('b', '', r.name));
    const sub = el('span'); sub.append(link('https://www.tiktok.com/' + r.handle, r.handle), document.createTextNode(' · ' + r.sale + (r.followers ? ' · ' + fNum(r.followers) + ' follower' : '')));
    pn.append(sub);
    const mid = el('div');
    if (r.videos) {
      const mix = el('div', 'tk-ndmix'); mix.setAttribute('role', 'img');
      mix.setAttribute('aria-label', ND_MIX.filter(([k]) => r[k]).map(([k, lab]) => lab + ' ' + r[k]).join(', '));
      for (const [k] of ND_MIX) if (r[k]) { const sp = el('span', 'k-' + k); sp.style.flexGrow = r[k]; mix.append(sp); }
      mid.append(mix, el('div', 'tk-ndcap', r.oppo + '/' + r.captioned + ' video có chữ là OPPO' + (r.oppo_share !== null ? ' (' + Math.round(r.oppo_share * 100) + '%)' : '')
        + (r.canhan ? ', ' + r.canhan + ' cá nhân, trend' : '') + (r.trong ? ', ' + r.trong + ' không có chữ' : '')));
    } else mid.append(el('div', 'tk-ndcap', r.read_error ? 'Robot chưa đọc được kênh này' : 'Chưa có video trong khoảng này'));
    const go = el('div', 'tk-ndgo'); go.append(el('span', 'tk-pill ' + ND_PILL[r.group], r.decision), el('span', '', r.proposal));
    line.append(pn, mid, go); list.append(line);
  }
  if (!rows.length) list.append(el('p', 'tk-note', 'Team này chưa có kênh trong phần đánh giá nội dung.'));
}
async function loadND() {
  NDD = await fetch('data/noi_dung.json?t=' + Date.now(), {cache: 'no-store'}).then((r) => r.ok ? r.json() : null).catch(() => null);
  renderND();
}
$('nut-tai-lai').addEventListener('click', () => loadND());
const _render = render;
render = function () { _render(); renderND(); showTab(TAB, false); };
loadND();
/* Đề xuất xây dựng kênh: theo team Sale, đề xuất + gợi ý nội dung + tiến độ tháng */
let DXD = null;
const DX = [['doi', 'Thay đổi kênh', 'bad'], ['giu', 'Giữ kênh, dọn nội dung', 'warn'], ['duytri', 'Duy trì, đẩy mạnh', 'cy'], ['tot', 'Đang làm tốt', 'ok'], ['chua', 'Chưa có kênh / chưa đánh giá', 'mute']];
const DX_ST = {dat: ['Đạt', 'ok'], dung: ['Đúng nhịp', 'cy'], cham: ['Chậm nhịp', 'bad'], chua: ['Chưa làm', 'mute']};
/* bảng chi tiết từng Sale: mỗi kênh 1 dòng, tải được Excel (CSV) */
const DX_ORD = {doi: 0, giu: 1, duytri: 2, tot: 3, chua: 4};
const DX_CL = {doi: 'bad', giu: 'warn', duytri: 'cy', tot: 'ok', chua: 'mute'};
const pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
function dxRows(pgs) {
  const out = [];
  for (const r of [...pgs].sort((a, b) => DX_ORD[a.group] - DX_ORD[b.group] || a.name.localeCompare(b.name, 'vi'))) {
    const ks = r.kenh.length ? [...r.kenh].sort((a, b) => (b.handle === r.main) - (a.handle === r.main)) : [null];
    for (const k of ks) {
      const phu = k && k.handle !== r.main;
      out.push({r, k, name: r.name, sale: r.sale, handle: k ? k.handle : '', f: k ? k.f : null,
        n: k ? k.n : null, o: k ? k.o : null, ca: k ? k.canhan : null, tr: k ? k.trong : null,
        po: k ? pc(k.o, k.cap) : '—', pca: k ? pc(k.canhan, k.cap) : '—', ot: k ? k.o_thang : null,
        de: phu ? (r.short.startsWith('Dồn') ? 'Dừng đăng, dồn về ' + r.main : 'Kênh phụ') : r.short,
        g: phu ? 'mute' : DX_CL[r.group], tt: phu ? '' : r.progress.text});
    }
  }
  return out;
}
const DX_COLS = [['PG', 'name'], ['Kênh TikTok', 'handle'], ['Follow', 'f'], ['Video từ ' , 'n'], ['Video OPPO', 'o'], ['Video cá nhân, khác', 'ca'], ['Không có chữ', 'tr'], ['% OPPO', 'po'], ['% cá nhân', 'pca'], ['Video OPPO tháng này', 'ot'], ['Đề xuất', 'de'], ['Tiến độ', 'tt']];
function dxTable(pgs) {
  const wrap = el('div', 'tk-scroll tk-dxtab'), t = el('table'), th = el('thead'), tr = el('tr');
  for (const [lab] of DX_COLS) tr.append(el('th', '', lab === 'Video từ ' ? 'Video từ ' + fDay(DXD.tu) : lab));
  th.append(tr); t.append(th);
  const tb = el('tbody');
  for (const x of dxRows(pgs)) {
    const de = el('span', 'tk-pill ' + x.g, x.de);
    const h = x.handle ? link('https://www.tiktok.com/' + x.handle, x.handle) : el('span', 'tk-note', 'Chưa có kênh');
    tb.append(row([[x.name, 'nm', 'PG'], [h, '', 'Kênh'], [fNum(x.f), 'n', 'Follow'], [fNum(x.n), 'n', 'Video từ ' + fDay(DXD.tu)], [fNum(x.o), 'n', 'Video OPPO'],
      [fNum(x.ca), 'n', 'Cá nhân, khác'], [fNum(x.tr), 'n', 'Không có chữ'], [x.po, 'n b', '% OPPO'], [x.pca, 'n', '% cá nhân'], [fNum(x.ot), 'n', 'OPPO tháng này'], [de, '', 'Đề xuất'], [x.tt, 'sm', 'Tiến độ']]));
  }
  t.append(tb); wrap.append(t); return wrap;
}
function dxCsv(pgs, ten) {
  const q = (v) => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
  const lines = [['Sale', ...DX_COLS.map(([l]) => l === 'Video từ ' ? 'Video từ ' + fDay(DXD.tu) : l), 'Lý do', 'Việc cần làm'].map(q).join(',')];
  for (const x of dxRows(pgs)) lines.push([x.sale, ...DX_COLS.map(([, k]) => x[k]), x.handle === x.r.main || !x.handle ? x.r.reason : '', x.handle === x.r.main || !x.handle ? x.r.actions.join('; ') : ''].map(q).join(','));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], {type: 'text/csv;charset=utf-8'}));
  a.download = 'De_xuat_xay_kenh_' + ten.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/\s+/g, '_') + '_' + DXD.den.split('-').reverse().join('') + '.csv';
  document.body.append(a); a.click(); a.remove();
}
function renderDXBang(mine) {
  const box = $('dx-bang'); box.replaceChildren();
  const by = new Map();
  for (const r of mine) { const a = by.get(r.sale) || []; a.push(r); by.set(r.sale, a); }
  const head = el('div', 'tk-dxbh'); head.append(el('h3', '', 'Bảng chi tiết từng Sale'));
  const all = el('button', 'tk-btn tk-sm', '⬇ Tải Excel ' + (S.sale ? 'team này' : 'cả khu vực')); all.type = 'button';
  all.onclick = () => dxCsv(mine, S.sale || 'KV_Hue'); head.append(all); box.append(head);
  box.append(el('p', 'tk-note', '% OPPO và % cá nhân tính trên video có chữ. Mỗi kênh một dòng; PG có 2 kênh thì kênh phụ ghi ở dòng dưới.'));
  for (const [s, a] of [...by.entries()].sort((x, y) => y[1].length - x[1].length)) {
    const d = el('details', 'tk-dxsale'); d.open = !!S.sale;
    const sm = el('summary'); const c = {}; for (const r of a) c[r.short] = (c[r.short] || 0) + 1;
    sm.append(el('b', '', 'Team ' + s), document.createTextNode(' · ' + a.length + ' PG · ' + Object.entries(c).map(([k, v]) => v + ' ' + k[0].toLowerCase() + k.slice(1)).join(' · ')));
    d.append(sm);
    const b = el('button', 'tk-btn tk-sm tk-ghost', '⬇ Tải Excel team ' + s); b.type = 'button'; b.onclick = () => dxCsv(a, s);
    d.append(dxTable(a), b); box.append(d);
  }
}
function renderDX() {
  const list = $('dx-list'), sales = $('dx-sales');
  if (!list || !sales) return;
  list.replaceChildren(); sales.replaceChildren();
  if (!DXD) { list.append(el('p', 'tk-note', 'Chưa tải được dữ liệu đề xuất, thử bấm tải lại.')); return; }
  const all = DXD.pg, mine = S.sale ? all.filter((r) => r.sale === S.sale) : all;
  const cnt = (rows) => { const c = {total: rows.length, s_dat: 0, s_dung: 0, s_cham: 0, s_chua: 0}; for (const [k] of DX) c[k] = 0; for (const r of rows) { c[r.group] += 1; c['s_' + r.progress.status] += 1; } return c; };
  const c = cnt(mine);
  set('dx-scope', S.sale ? 'Team ' + S.sale : 'Cả khu vực');
  for (const k of ['total', 'doi', 'giu', 'duytri', 'tot', 'chua']) set('dx-' + k, fNum(c[k]));
  for (const k of ['dat', 'dung', 'cham']) set('dx-' + k, fNum(c['s_' + k]));
  set('dx-chuaxong', fNum(c.s_chua));
  set('dx-thang', DXD.thang); set('dx-thang2', DXD.thang); set('dx-ngay', DXD.ngay_trong_thang + '/' + DXD.so_ngay); set('dx-can', String(DXD.can));
  set('dx-moc', fDate(DXD.moc_ngay)); set('dx-fngay', fDate(DXD.follow_ngay));
  renderDXBang(mine);
  const mua = $('dx-mua'); mua.replaceChildren(); for (const t of DXD.mua) mua.append(el('li', '', t));
  if (!S.sale) {
    const by = new Map();
    for (const r of all) { const a = by.get(r.sale) || []; a.push(r); by.set(r.sale, a); }
    const head = el('div', 'tk-dxs head'); head.append(el('span', '', 'Team Sale'), ...DX.map(([k, lab, cl]) => el('span', 'tk-pill ' + cl, lab.split(',')[0].split(' /')[0])), el('span', '', 'Tiến độ tháng'));
    sales.append(head);
    for (const [s, a] of [...by.entries()].sort((x, y) => y[1].length - x[1].length)) {
      const k = cnt(a), line = el('div', 'tk-dxs');
      const b = el('button', 'tk-pick', s + ' (' + a.length + ')'); b.type = 'button'; b.onclick = () => pickSale(s, false);
      line.append(b, ...DX.map(([g]) => el('span', k[g] ? 'n' : 'n z', String(k[g]))), el('span', 'tk-dxp', k.s_dat + ' đạt · ' + k.s_dung + ' đúng nhịp · ' + k.s_cham + ' chậm'));
      sales.append(line);
    }
  }
  for (const [g, lab, cl] of DX) {
    const rows = mine.filter((r) => r.group === g);
    if (!rows.length) continue;
    const box = el('details', 'tk-dxg'); if (g !== 'tot') box.open = !!S.sale || g === 'doi';
    const sm = el('summary'); sm.append(el('span', 'tk-pill ' + cl, lab), document.createTextNode(' ' + rows.length + ' PG'));
    box.append(sm);
    rows.sort((a, b) => ({cham: 0, chua: 1, dung: 2, dat: 3}[a.progress.status] - {cham: 0, chua: 1, dung: 2, dat: 3}[b.progress.status]) || a.name.localeCompare(b.name, 'vi'));
    for (const r of rows) {
      const card = el('div', 'tk-dxc');
      const top = el('div', 'tk-dxt');
      const pn = el('div', 'tk-pn'); pn.append(el('b', '', r.name));
      const sub = el('span');
      if (r.main) sub.append(link('https://www.tiktok.com/' + r.main, r.main));
      const mk = r.kenh.find((k) => k.handle === r.main);
      sub.append(document.createTextNode((r.main ? ' · ' : '') + r.sale + (mk && mk.f !== null && mk.f !== undefined ? ' · ' + fNum(mk.f) + ' follow' : '')));
      pn.append(sub);
      const p = r.progress, st = DX_ST[p.status];
      const pr = el('div', 'tk-dxpr');
      const tr = el('div', 'tk-track'); const bar = el('div', 'tk-bar'); bar.style.width = Math.min(100, (p.o_thang || 0) / 8 * 100) + '%'; tr.append(bar);
      pr.append(el('span', 'tk-pill ' + st[1], st[0]), tr, el('small', '', p.text));
      top.append(pn, pr); card.append(top);
      card.append(el('p', 'tk-dxr', r.reason));
      if (mk && mk.n) card.append(el('p', 'tk-note', 'Từ ' + fDay(DXD.tu) + ': ' + mk.o + ' video OPPO, ' + mk.canhan + ' video cá nhân / khác' + (mk.trong ? ', ' + mk.trong + ' video không có chữ' : '')));
      if (r.actions.length) { const ul = el('ul', 'tk-dxa'); for (const a of r.actions) ul.append(el('li', '', a)); card.append(ul); }
      const id = el('details', 'tk-dxi'); id.append(el('summary', '', 'Gợi ý nội dung')); const ul2 = el('ul'); for (const t of r.ideas) ul2.append(el('li', '', t)); id.append(ul2); card.append(id);
      if (p.group_moc !== r.group) card.append(el('p', 'tk-note', 'Ngày ' + fDate(DXD.moc_ngay) + ' xếp nhóm: ' + p.label_moc));
      if (p.kenh_moi && p.kenh_moi.length) card.append(el('p', 'tk-ok', 'Đã có kênh mới: ' + p.kenh_moi.join(', ')));
      box.append(card);
    }
    list.append(box);
  }
  if (!mine.length) list.append(el('p', 'tk-note', 'Team này chưa có PG trong phần đề xuất.'));
}
async function loadDX() {
  DXD = await fetch('data/de_xuat.json?t=' + Date.now(), {cache: 'no-store'}).then((r) => r.ok ? r.json() : null).catch(() => null);
  renderDX();
}
$('nut-tai-lai').addEventListener('click', () => loadDX());
const _render2 = render;
render = function () { _render2(); renderDX(); showTab(TAB, false); };
loadDX();
/* Tiến độ 20 video xây kênh: theo tháng + hashtag + team đang chọn */
const V20 = 20;
function renderV20() {
  if (!D) return;
  const [mm, yy] = S.month.split('/').map(Number);
  const days = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const capM = Number(D.at.slice(5, 7)), capY = Number(D.at.slice(0, 4)), capD = Number(D.at.slice(8, 10));
  const cur = capY === yy && capM === mm, past = yy * 12 + mm < capY * 12 + capM;
  const d = cur ? capD : past ? days : 0, can = Math.ceil(V20 * d / days), left = Math.max(1, days - d + (cur ? 1 : 0));
  const allN = {}; if (RAW) for (const v of RAW.v) if (v.month === S.month) allN[v.handle] = (allN[v.handle] || 0) + 1;
  // gộp theo PG (giống Central): PG có 2 kênh tính chung 1 mục tiêu 20 video
  const nhom = {}; for (const r of inSale(inMonth(D.byCh))) (nhom[r.ma || r.name] = nhom[r.ma || r.name] || []).push(r);
  const pgs = Object.values(nhom).map((rs) => {
    const tot = rs.filter((r) => r.state !== 'Chưa có kênh' && r.state !== 'Không tìm thấy'), b = tot[0] || rs[0];
    return {...b, hs: rs.map((r) => r.handle).filter(Boolean), handle: rs.map((r) => r.handle).filter(Boolean).join(' + '),
      videos: tot.length ? tot.reduce((a, r) => a + (r.videos || 0), 0) : b.videos};
  });
  const rows = pgs.map((r) => {
    const n = r.videos || 0, nok = r.state === 'Chưa có kênh' || r.state === 'Không tìm thấy';
    const st = nok ? r.state : n >= V20 ? 'Đạt' : n >= can ? 'Đúng nhịp' : 'Chậm nhịp';
    return {...r, n, nok, st, thieu: Math.max(0, V20 - n), moi: n >= V20 || nok || past ? null : (V20 - n) / left, all: r.hs.reduce((a, h) => a + (allN[h] || 0), 0)};
  });
  const cnt = (k) => rows.filter((r) => r.st === k).length;
  const ok = rows.filter((r) => !r.nok), tong = ok.reduce((a, r) => a + Math.min(V20, r.n), 0);
  set('v20-thang', S.month); set('v20-scope', S.sale ? 'Team ' + S.sale + ': ' + rows.length + ' PG' : 'Cả khu vực: ' + rows.length + ' PG');
  set('v20-tag', S.tag ? 'video gắn ' + tagName() : 'mọi video');
  set('v20-nhip', past ? 'Tháng đã kết thúc, mỗi PG cần đủ 20 video.' : 'Hôm nay là ngày ' + d + '/' + days + ', cần ' + can + ' video tới hôm nay để kịp 20 video trong tháng.');
  set('v20-dat', fNum(cnt('Đạt'))); set('v20-dung', fNum(cnt('Đúng nhịp'))); set('v20-cham', fNum(cnt('Chậm nhịp')));
  set('v20-zero', fNum(ok.filter((r) => !r.n).length)); set('v20-tong', fNum(tong)); set('v20-mt', fNum(ok.length * V20));
  set('v20-pct', ok.length ? Math.round(tong / (ok.length * V20) * 100) + '%' : '—');
  const bar = (p) => { const t = el('div', 'tk-track'); const b = el('div', 'tk-bar'); b.style.width = Math.min(100, p) + '%'; t.append(b); const w = el('div', 'tk-v20bar'); w.append(t, el('small', '', Math.round(p) + '%')); return w; };
  const pill = (st) => el('span', 'tk-pill ' + (st === 'Đạt' ? 'ok' : st === 'Đúng nhịp' ? 'cy' : st === 'Chậm nhịp' ? 'bad' : 'mute'), st);
  // theo team
  const teams = {}; for (const r of rows) (teams[r.sale] = teams[r.sale] || []).push(r);
  const tb = $('v20-team'); tb.replaceChildren();
  for (const [t, rs] of Object.entries(teams).sort((a, b) => a[0].localeCompare(b[0], 'vi'))) {
    const o = rs.filter((r) => !r.nok), sum = o.reduce((a, r) => a + Math.min(V20, r.n), 0);
    const c = (k) => rs.filter((r) => r.st === k).length;
    tb.append(row([[t, '', 'Team Sale'], [fNum(rs.length), 'n', 'PG'], [fNum(c('Đạt')), 'n', 'Đạt 20'], [fNum(c('Đúng nhịp')), 'n', 'Đúng nhịp'], [fNum(c('Chậm nhịp')), 'n', 'Chậm nhịp'],
      [o.length ? (o.reduce((a, r) => a + r.n, 0) / o.length).toFixed(1).replace('.', ',') : '—', 'n', 'Video TB / PG'], [bar(o.length ? sum / (o.length * V20) * 100 : 0), '', 'Tiến độ team']]));
  }
  // từng PG
  const ord = {'Chậm nhịp': 0, 'Đúng nhịp': 1, 'Đạt': 2, 'Không tìm thấy': 3, 'Chưa có kênh': 4};
  rows.sort((a, b) => ord[a.st] - ord[b.st] || a.n - b.n || a.name.localeCompare(b.name, 'vi'));
  const pb = $('v20-pg'); pb.replaceChildren();
  for (const r of rows) pb.append(row([[r.name, '', 'PG'], [r.sale, '', 'Team Sale'], [r.handle ? (r.handle[0] === '@' ? r.handle : '@' + r.handle) : '—', '', 'Kênh'],
    [r.nok ? '—' : r.n + '/' + V20, 'n b', 'Video đạt'], [r.nok ? '—' : bar(r.n / V20 * 100), '', 'Tiến độ'], [r.nok ? '—' : fNum(r.thieu), 'n', 'Còn thiếu'],
    [r.moi === null ? '—' : r.moi.toFixed(1).replace('.', ','), 'n', 'Cần mỗi ngày'], [r.nok ? '—' : fNum(r.all), 'n', 'Mọi video trong tháng'], [pill(r.st), '', 'Trạng thái']]));
  if (!rows.length) pb.append(row([['Chưa có PG trong phạm vi đang chọn.', '', '']]));
}
const _render3 = render;
render = function () { _render3(); renderV20(); showTab(TAB, false); };
/* Chương trình #OPPOHUE + #VOR17: xếp hạng đủ 10 clip sớm nhất */
const VOR_DU = 10, VOR_TOP = 13;
const vorTime = (id) => { try { return Number(BigInt(id) >> 32n) * 1000; } catch (e) { return 0; } };
const fGio = (ms) => { const d = new Date(ms + 7 * 3600e3); const p = (n) => String(n).padStart(2, '0'); return p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ' ' + p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1); };
const VOR_SAI = (t) => t.some((x) => x !== '#vor17' && x.length >= 4 && /^#v[o0ơô]r?_?1?7?$/u.test(x));
function renderVOR() {
  if (!RAW) return;
  const chs = S.sale ? RAW.c.filter((c) => c.sale === S.sale) : RAW.c;
  const vids = RAW.v.filter((v) => v.date >= '2026-12-24' && (!S.sale || v.sale === S.sale));
  const tu = (v) => (v.tags || '').toLowerCase().split(/[^#\p{L}\p{N}_]+/u);
  const dung = vids.filter((v) => { const t = tu(v); return t.includes('#oppohue') && t.includes('#vor17'); });
  // gộp theo PG (mã nhân viên), PG có 2 kênh tính chung
  const pg = {};
  for (const c of chs) { const k = c.ma || c.name || c.handle; (pg[k] = pg[k] || {name: c.name || c.handle, sale: c.sale || 'Chưa gán Sale', hs: [], ok: false, clips: []}).hs.push(c.handle); if (c.found === true) pg[k].ok = true; }
  const keyOf = {}; for (const c of chs) keyOf[c.handle] = c.ma || c.name || c.handle;
  for (const v of dung) { const k = keyOf[v.handle]; if (k && pg[k]) pg[k].clips.push({...v, t: vorTime(v.id)}); }
  const rows = Object.values(pg);
  for (const r of rows) { r.clips.sort((a, b) => a.t - b.t); r.n = r.clips.length; r.views = r.clips.reduce((a, v) => a + (v.views || 0), 0); r.t10 = r.n >= VOR_DU ? r.clips[VOR_DU - 1] : null; }
  const du = rows.filter((r) => r.t10).sort((a, b) => a.t10.t - b.t10.t), co = rows.filter((r) => r.n);
  set('vor-scope', S.sale ? 'Team ' + S.sale + ': ' + rows.length + ' PG' : 'Cả khu vực: ' + rows.length + ' PG');
  set('vor-at', D ? D.at.slice(11, 16) + ' ngày ' + fDate(D.at) : '—');
  set('vor-tong', fNum(dung.length)); set('vor-pg', fNum(co.length)); set('vor-du', fNum(du.length));
  set('vor-dang', fNum(co.length - du.length)); set('vor-chua', fNum(rows.length - co.length));
  set('vor-top-note', du.length ? 'Đã có ' + du.length + ' PG đủ 10 clip, ' + Math.min(VOR_TOP, du.length) + ' bạn đầu được đánh dấu Top ' + VOR_TOP + '.' : 'Chưa có PG nào đủ 10 clip.');
  const rk = $('vor-rank'); rk.replaceChildren();
  du.forEach((r, i) => {
    const top = i < VOR_TOP, hang = el('span', 'tk-pill ' + (top ? 'ok' : 'mute'), top ? 'Top ' + (i + 1) : String(i + 1));
    const tr = row([[hang, 'n', 'Hạng'], [r.name, top ? 'b' : '', 'PG'], [r.sale, '', 'Team Sale'], [fNum(r.n), 'n', 'Số clip'], [fGio(r.t10.t), '', 'Clip thứ 10 lúc'], [fNum(r.views), 'n', 'Tổng view'], [link(r.t10.link, 'Xem'), '', 'Clip thứ 10']]);
    rk.append(tr);
  });
  if (!du.length) rk.append(row([['Chưa có PG nào đủ 10 clip.', '', '']]));
  const teams = {}; for (const r of rows) (teams[r.sale] = teams[r.sale] || []).push(r);
  const tb = $('vor-team'); tb.replaceChildren();
  const bar = (p) => { const t = el('div', 'tk-track'); const b = el('div', 'tk-bar'); b.style.width = Math.min(100, p) + '%'; t.append(b); const w = el('div', 'tk-v20bar'); w.append(t, el('small', '', Math.round(p) + '%')); return w; };
  for (const [t, rs] of Object.entries(teams).sort((a, b) => b[1].reduce((x, r) => x + r.n, 0) - a[1].reduce((x, r) => x + r.n, 0) || a[0].localeCompare(b[0], 'vi'))) {
    const c = rs.filter((r) => r.n).length;
    tb.append(row([[t, '', 'Team Sale'], [fNum(rs.length), 'n', 'PG'], [fNum(c), 'n', 'PG có clip'], [fNum(rs.filter((r) => r.t10).length), 'n', 'Đủ 10 clip'], [fNum(rs.reduce((a, r) => a + r.n, 0)), 'n', 'Tổng clip'], [bar(rs.length ? c / rs.length * 100 : 0), '', 'Tỉ lệ PG tham gia']]));
  }
  const cb = $('vor-chua-du'); cb.replaceChildren();
  const chua = rows.filter((r) => !r.t10).sort((a, b) => b.n - a.n || a.sale.localeCompare(b.sale, 'vi') || a.name.localeCompare(b.name, 'vi'));
  for (const r of chua) {
    const last = r.clips[r.clips.length - 1];
    cb.append(row([[r.name, '', 'PG'], [r.sale, '', 'Team Sale'], [r.ok ? r.hs.filter(Boolean).join(' + ') : (r.hs.filter(Boolean).length ? 'Robot chưa đọc được kênh' : 'Chưa khai báo kênh'), '', 'Kênh'], [fNum(r.n), 'n b', 'Số clip'], [fNum(VOR_DU - r.n), 'n', 'Còn thiếu'], [last ? link(last.link, fGio(last.t)) : '—', '', 'Clip gần nhất']]));
  }
  if (!chua.length) cb.append(row([['Tất cả PG đã đủ 10 clip.', '', '']]));
  const lb = $('vor-loi'); lb.replaceChildren();
  const loi = [];
  for (const v of vids) {
    const t = tu(v), hue = t.includes('#oppohue'), vor = t.includes('#vor17');
    if (vor && !hue) loi.push([v, 'Thiếu #OPPOHUE']);
    else if (hue && !vor && VOR_SAI(t)) loi.push([v, 'Gắn sai #VOR17']);
  }
  loi.sort((a, b) => b[0].date.localeCompare(a[0].date));
  for (const [v, why] of loi) lb.append(row([[fDay(v.date), '', 'Ngày'], [v.name, '', 'PG'], [v.sale, '', 'Team Sale'], [v.tags || '—', '', 'Hashtag đang có'], [el('span', 'tk-pill bad', why), '', 'Lỗi'], [link(v.link, 'Xem'), '', 'Video']]));
  if (!loi.length) lb.append(row([['Không có clip nào gắn thiếu hoặc sai.', '', '']]));
}
const _render4 = render;
render = function () { _render4(); renderVOR(); showTab(TAB, false); };
/* Đường đua TikTok KV Huế: Top Tuần, Top Tháng (số do robot tính sẵn trong data/duong_dua.json) */
const DD = {that: null, thu: null, nguon: null, ky: null};
const fTien = (n) => num.format(n) + 'đ';
const fD2 = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
const DD_TT = {chot: 'Đã chốt', dang_chay: 'Đang chạy, số tạm tính', chua_toi: 'Chưa bắt đầu', xem_thu: 'Xem thử'};
async function loadDD() {
  const t = '?t=' + Date.now();
  [DD.that, DD.thu] = await Promise.all(['data/duong_dua.json', 'data/duong_dua_thu.json'].map((p) => fetch(p + t, {cache: 'no-store'}).then((r) => r.ok ? r.json() : null).catch(() => null)));
  renderDD();
}
function renderDD() {
  const box = $('duong-dua'); if (!box) return;
  const nguon = $('dd-nguon'); nguon.replaceChildren();
  const opts = [['that', DD.that ? 'Tháng ' + DD.that.thang : null], ['thu', DD.thu ? 'Xem thử bằng số tháng ' + DD.thu.thang : null]].filter((x) => x[1]);
  if (!opts.length) { set('dd-sum', 'Chưa có số Đường đua, robot sẽ tính từ lần đọc tới.'); return; }
  if (!opts.some((x) => x[0] === DD.nguon)) DD.nguon = DD.that && DD.that.thang_kq.trang_thai === 'chua_toi' && DD.thu ? 'thu' : opts[0][0];
  for (const [k, lab] of opts) { const b = el('button', k === DD.nguon ? 'on' : '', lab); b.type = 'button'; b.onclick = () => { DD.nguon = k; DD.ky = null; renderDD(); }; nguon.append(b); }
  const d = DD[DD.nguon];
  // kỳ mặc định: tuần đang chạy, nếu chưa bắt đầu thì tuần 1
  const kys = [...d.tuan.map((w) => ({id: 'T' + w.so, lab: 'Tuần ' + w.so + ' · ' + fD2(w.tu) + '–' + fD2(w.den), ...w, loai: 'tuan'})),
    {id: 'TH', lab: 'Cả tháng', ...d.thang_kq, loai: 'thang'}];
  if (!DD.ky || !kys.some((k) => k.id === DD.ky)) DD.ky = (kys.find((k) => k.trang_thai === 'dang_chay' && k.loai === 'tuan') || [...kys].reverse().find((k) => k.loai === 'tuan' && k.trang_thai !== 'chua_toi') || kys[0]).id;
  const kyb = $('dd-ky'); kyb.replaceChildren();
  for (const k of kys) { const b = el('button', k.id === DD.ky ? 'on' : '', k.lab + (k.trang_thai === 'chot' ? ' ✓' : '')); b.type = 'button'; b.onclick = () => { DD.ky = k.id; renderDD(); }; kyb.append(b); }
  const k = kys.find((x) => x.id === DD.ky);
  set('dd-thang', d.thang);
  set('dd-sum', (d.xem_thu ? 'Đây là bản xem thử: tính điểm bằng số tháng ' + d.thang + ' để xem trước cách xếp hạng, không trao giải. ' : 'Chương trình chạy từ 1/' + d.thang.replace(/^0/, '') + '. ')
    + 'Số đọc lúc ' + (d.doc_luc ? d.doc_luc.slice(11, 16) + ' ngày ' + fDate(d.doc_luc) : '—') + '.');
  const min = k.loai === 'tuan' ? d.toi_thieu.tuan : d.toi_thieu.thang;
  set('dd-trang-thai', (DD_TT[k.trang_thai] || '') + (k.trang_thai === 'chot' && k.chot_luc ? ' lúc ' + k.chot_luc.slice(11, 16) + ' ngày ' + fDate(k.chot_luc) : '')
    + ' · Cần tối thiểu ' + min + ' video để xét giải.' + (k.trang_thai === 'dang_chay' ? ' Thứ hạng còn thay đổi tới khi chốt.' : ''));
  const rows = (k.rows || []).filter((r) => !S.sale || r.sale === S.sale);
  const win = $('dd-giai'); win.replaceChildren();
  for (const r of (k.rows || []).filter((x) => x.giai)) {
    const c = el('div', 'w ' + (r.giai === 'Top 1' || r.giai === 'Giải Nhất' ? 'g1' : 'g2'));
    c.append(el('small', '', r.giai + (d.xem_thu ? ' (xem thử)' : '')), el('b', '', r.ten), el('small', '', r.sale + ' · ' + fNum(r.diem) + ' điểm'), el('span', 'tien', fTien(r.tien)));
    win.append(c);
  }
  if (!win.children.length) win.append(el('p', 'tk-note', k.trang_thai === 'chua_toi' ? 'Kỳ này chưa bắt đầu.' : 'Chưa có PG đủ điều kiện xét giải.'));
  const tb = $('dd-bang'); tb.replaceChildren();
  for (const r of rows) {
    const vid = r.video + (r.reup ? ' (' + r.reup + ' reup)' : '');
    const tr = row([[r.hang ? String(r.hang) : '—', 'n', 'Hạng'], [r.ten, r.giai ? 'b' : '', 'PG'], [r.sale, '', 'Team Sale'], [vid, 'n', 'Video'], [fNum(r.view), 'n', 'View'], [fNum(r.tt), 'n', 'Tương tác'],
      [r.follow_co ? '+' + fNum(r.follow) : '—', 'n', 'Follower tăng'], [fNum(r.diem), 'n b', 'Điểm'],
      [r.giai ? el('span', 'tk-pill ok', r.giai + ' · ' + (r.tien / 1000) + 'k') : r.du_dk ? '' : el('span', 'tk-pill mute', !r.doc_duoc ? 'Robot chưa đọc được kênh' : 'Chưa đủ ' + min + ' video'), '', 'Giải']]);
    if (!r.du_dk) tr.className = 'tk-ddout';
    tb.append(tr);
  }
  if (!rows.length) tb.append(row([[k.trang_thai === 'chua_toi' ? 'Kỳ này chưa bắt đầu.' : 'Chưa có PG trong phạm vi đang chọn.', '', '']]));
}
/* Bảng vàng: Top PG Đường đua, trình bày kiểu bảng xếp hạng game */
const BV = {ky: null};
const ollieSo = (k) => { let x = 0; for (const ch of String(k)) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x % 7; };   // mỗi PG giữ một Ollie cố định
const vietTat = (ten) => { const w = (ten || '?').trim().split(/\s+/); return (w[w.length - 1][0] || '?').toUpperCase(); };
function demSo(e, to) {   // số chạy từ 0 lên điểm thật
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { e.textContent = fNum(to); return; }
  const t0 = performance.now(), d = 900;
  const step = (t) => { const k = Math.min(1, (t - t0) / d); e.textContent = fNum(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function renderBV() {
  if (!$('bang-vang')) return;
  const d = DD[DD.nguon] || DD.that || DD.thu;
  const ng = $('bv-nguon'); ng.replaceChildren();
  if (!d) { $('bv-podium').replaceChildren(el('p', 'bv-empty', 'Chưa có số Đường đua.')); return; }
  for (const [k, lab] of [['that', DD.that ? 'Tháng ' + DD.that.thang : null], ['thu', DD.thu ? 'Xem thử tháng ' + DD.thu.thang : null]].filter((x) => x[1])) {
    const b = el('button', k === DD.nguon ? 'on' : '', lab); b.type = 'button'; b.onclick = () => { DD.nguon = k; BV.ky = null; renderDD(); }; ng.append(b);
  }
  const kys = [...d.tuan.map((w) => ({id: 'T' + w.so, lab: 'Tuần ' + w.so, ...w, loai: 'tuan'})), {id: 'TH', lab: 'Cả tháng', ...d.thang_kq, loai: 'thang'}];
  if (!BV.ky || !kys.some((k) => k.id === BV.ky)) BV.ky = (kys.find((k) => k.loai === 'tuan' && k.trang_thai === 'dang_chay') || [...kys].reverse().find((k) => k.loai === 'tuan' && k.trang_thai !== 'chua_toi') || kys[0]).id;
  const kb = $('bv-ky'); kb.replaceChildren();
  for (const k of kys) { const b = el('button', k.id === BV.ky ? 'on' : '', k.lab + (k.trang_thai === 'chot' ? ' ✓' : '')); b.type = 'button'; b.onclick = () => { BV.ky = k.id; renderBV(); }; kb.append(b); }
  const k = kys.find((x) => x.id === BV.ky), i = kys.indexOf(k);
  set('bv-luc', d.doc_luc ? 'Cập nhật ' + d.doc_luc.slice(11, 16) + ' · ' + fDay(d.doc_luc) : '—');
  const min = k.loai === 'tuan' ? d.toi_thieu.tuan : d.toi_thieu.thang;
  set('bv-sub', (d.xem_thu ? 'Xem thử bằng số tháng ' + d.thang + ', không trao giải. ' : '') + (k.loai === 'tuan' ? 'Tuần ' + k.so + ': ' + fD2(k.tu) + '–' + fD2(k.den) : 'Cả tháng ' + d.thang)
    + ' · ' + (DD_TT[k.trang_thai] || '') + ' · Xếp hạng PG có từ ' + min + ' video.');
  const du = (k.rows || []).filter((r) => r.du_dk);
  // hạng tuần trước để hiện mũi tên lên / xuống
  const truoc = {}; if (k.loai === 'tuan' && i > 0) (kys[i - 1].rows || []).filter((r) => r.du_dk).forEach((r, j) => { truoc[r.ma || r.ten] = j + 1; });
  const pod = $('bv-podium'); pod.replaceChildren();
  if (!du.length) pod.append(el('p', 'bv-empty', k.trang_thai === 'chua_toi' ? 'Kỳ này chưa bắt đầu. Chuẩn bị xuất phát!' : 'Chưa có PG đủ ' + min + ' video.'));
  du.slice(0, 3).forEach((r, j) => {
    const c = el('div', 'bv-p r' + (j + 1)); c.append(el('span', 'sh'));
    if (j === 0) c.append(el('span', 'bv-crown', '👑'));
    const fg = el('div', 'bv-fig'); const im = document.createElement('img'); im.src = 'img/ollie/top' + (j + 1) + '.webp'; im.alt = ''; im.decoding = 'async'; fg.append(im);
    c.append(el('span', 'bv-medal', String(j + 1)), fg);
    if (r.giai) c.append(el('span', 'gl', r.giai.toUpperCase()));
    c.append(el('b', '', r.ten), el('span', 'tm', r.sale));
    const sc = el('span', 'sc'); const n = el('span', '', '0'); sc.append(n, el('small', '', 'điểm')); c.append(sc); demSo(n, r.diem);
    const st = el('span', 'st'); st.append(el('span', '', r.video + ' video'), el('span', '', fNum(r.view) + ' view')); c.append(st);
    if (r.tien) c.append(el('span', 'pz', '🎁 ' + fTien(r.tien)));
    if (S.sale && r.sale === S.sale) c.style.outline = '2px solid #25f4ee';
    pod.append(c);
  });
  const ls = $('bv-list'); ls.replaceChildren();
  const top = du[0] ? du[0].diem : 1;
  du.slice(3, 20).forEach((r, j) => {
    const h = j + 4, li = el('li', 'bv-r' + (h <= 10 ? ' top10' : '') + (S.sale && r.sale === S.sale ? ' mine' : ''));
    li.style.animationDelay = (0.5 + j * 0.05) + 's';
    const nm = el('div', 'nm'); nm.append(el('b', '', r.ten), el('span', '', r.sale + ' · ' + r.video + ' video · ' + fNum(r.view) + ' view'));
    const bar = el('div', 'bv-bar'); const bi = el('i'); bi.style.width = Math.max(4, r.diem / top * 100) + '%'; bar.append(bi); nm.append(bar);
    const pt = el('div', 'pt', fNum(r.diem)); const t = truoc[r.ma || r.ten];
    pt.append(k.loai !== 'tuan' || i === 0 ? el('small', '', 'điểm') : !t ? el('small', 'bv-new', '★ mới vào') : t > h ? el('small', 'bv-up', '▲ ' + (t - h)) : t < h ? el('small', 'bv-dn', '▼ ' + (h - t)) : el('small', 'bv-eq', '= giữ hạng'));
    const av = document.createElement('img'); av.className = 'bv-hd-av'; av.alt = ''; av.loading = 'lazy'; av.src = 'img/ollie/h' + ollieSo(r.ma || r.ten) + '.webp';
    li.append(el('span', 'bv-rk', String(h)), av, nm, pt); ls.append(li);
  });
  const con = (k.rows || []).length - du.length;
  set('bv-more', (du.length > 20 ? 'Còn ' + (du.length - 20) + ' PG khác trong bảng. ' : '') + (con ? con + ' PG chưa đủ ' + min + ' video nên chưa lên bảng. Xem chi tiết ở tab 🏁 Đường đua.' : ''));
}
const _renderDD0 = renderDD;
renderDD = function () { _renderDD0(); renderBV(); };
$('nut-tai-lai').addEventListener('click', () => loadDD());
const _render5 = render;
render = function () { _render5(); renderDD(); showTab(TAB, false); };
loadDD();
showTab(TAB, false);
load(false);
})();
