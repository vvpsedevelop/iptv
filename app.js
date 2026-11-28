const API = {
  channels: "https://iptv-org.github.io/api/channels.json",
  logos: "https://iptv-org.github.io/api/logos.json",
  guides: "https://iptv-org.github.io/api/guides.json"
};
const STORAGE = {
  streams: "iptv.userStreams.v1",
  epgUrl: "iptv.epgUrl.v1"
};
const CATEGORY_LABELS = {
  all: "Все каналы", movies: "Фильмы", series: "Сериалы", music: "Музыка",
  news: "Новости", sports: "Спорт", general: "Общие"
};
const CATEGORY_MAP = {
  movies: "movies", film: "movies", cinema: "movies", series: "series", drama: "series",
  music: "music", news: "news", sports: "sports", sport: "sports", culture: "general",
  general: "general", entertainment: "general", kids: "general", animation: "general",
  documentary: "movies", comedy: "movies", business: "news", lifestyle: "general"
};
const RU_NAMES = {
  "firstchannel.ru":"Первый канал", "russia1.ru":"Россия 1", "russia24.ru":"Россия 24",
  "russiak.ru":"Россия Культура", "ntv.ru":"НТВ", "ctc.ru":"СТС", "tnt.ru":"ТНТ",
  "ren-tv.ru":"РЕН ТВ", "5tv.ru":"Пятый канал", "tv3.ru":"ТВ-3", "friday.ru":"Пятница!",
  "muztv.ru":"МУЗ-ТВ", "rutv.ru":"RU.TV", "bridgetv.ru":"Bridge TV",
  "1hdmusictelevision.ru":"Музыка Первого", "matchtv.ru":"Матч ТВ", "zvezda.ru":"Звезда",
  "otr.ru":"ОТР", "mir24.ru":"МИР 24", "tvcenter.ru":"ТВ Центр", "domashniy.ru":"Домашний",
  "carousel.ru":"Карусель", "rbk.ru":"РБК ТВ", "moscow24.ru":"Москва 24"
};
const FALLBACK_CHANNELS_URL = "./data/channels.json";
const $ = (selector) => document.querySelector(selector);
const state = {
  catalogue: [], logos: new Map(), guideIndex: new Map(), guideCache: new Map(),
  imported: loadStoredStreams(), selectedId: null, country: "all", category: "all",
  query: "", sort: "name", visibleLimit: 90, epgPrograms: new Map(), currentHls: null,
  currentStream: null, activeEpgUrl: localStorage.getItem(STORAGE.epgUrl) || "",
  guideIndexLoaded: false, isCatalogLoaded: false
};
const els = {
  grid: $("#channelGrid"), count: $("#channelCount"), allCount: $("#allCount"),
  message: $("#catalogMessage"), empty: $("#emptyState"), loadMore: $("#loadMore"),
  search: $("#searchInput"), heading: $("#channelHeading"), catalogStatus: $("#catalogStatus"),
  playlistStatus: $("#playlistStatus"), sourceSummary: $("#sourceSummary"),
  video: $("#video"), videoStage: $("#videoStage"), placeholder: $("#playerPlaceholder"),
  placeholderTitle: $("#placeholderTitle"), placeholderCopy: $("#placeholderCopy"),
  playerError: $("#playerError"), playerStatus: $("#playerStatus"),
  playerName: $("#playerChannelName"), playerMeta: $("#playerChannelMeta"), playerLogo: $("#playerLogo"),
  officialLink: $("#officialLink"), nowTitle: $("#nowTitle"), nowDescription: $("#nowDescription"),
  nowTime: $("#nowTime"), nextTitle: $("#nextTitle"), nextDescription: $("#nextDescription"),
  nextTime: $("#nextTime"), epgStatus: $("#epgStatus"), progress: $("#programmeProgress"),
  programmeDate: $("#programmeDate"), volume: $("#volumeControl"), mute: $("#muteButton"),
  sourcesDialog: $("#sourcesDialog"), playlistUrl: $("#playlistUrl"), epgUrl: $("#epgUrl")
};
const template = $("#channelTemplate");
let allVisible = [];

function loadStoredStreams() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE.streams) || "[]");
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
function saveStoredStreams() {
  try {
    localStorage.setItem(STORAGE.streams, JSON.stringify(state.imported));
    updateSourceStatus();
  } catch {
    showMessage("Не удалось сохранить список в браузере: возможно, превышен лимит локального хранилища.");
  }
}
function normalize(value) {
  return String(value || "").toLocaleLowerCase("ru")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zа-яё0-9]+/gi, "");
}
function validWebUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch { return false; }
}
function safeUrl(value) { return validWebUrl(value) ? value : ""; }
function firstCyrillicName(channel) {
  const names = Array.isArray(channel.alt_names) ? channel.alt_names : [];
  return names.find(name => /[\u0400-\u04ff]/.test(name)) || "";
}
function transliterateToRussian(value) {
  const source = String(value || "").replace(/([A-Z]{2,})/g, " $1 ");
  const special = source.replace(/\bTV\b/gi, " ТВ ").replace(/\bHD\b/gi, " HD ")
    .replace(/\bRU\b/gi, " RU ").replace(/\b24\b/g, " 24 ");
  const map = {shch:"щ",yo:"ё",zh:"ж",kh:"х",ts:"ц",ch:"ч",sh:"ш",yu:"ю",ya:"я",eh:"э",a:"а",b:"б",v:"в",g:"г",d:"д",e:"е",z:"з",i:"и",y:"й",k:"к",l:"л",m:"м",n:"н",o:"о",p:"п",r:"р",s:"с",t:"т",u:"у",f:"ф",h:"х",c:"к",j:"дж",w:"в",x:"кс"};
  let out = special.toLowerCase();
  for (const [latin, cyr] of Object.entries(map).sort((a,b)=>b[0].length-a[0].length)) {
    out = out.replaceAll(latin, cyr);
  }
  out = out.replace(/\s+/g," ").trim();
  return out ? out.charAt(0).toLocaleUpperCase("ru") + out.slice(1) : value;
}
function displayName(channel) {
  if (channel.country === "RU") {
    const byId = RU_NAMES[String(channel.id || "").toLowerCase()];
    if (byId) return byId;
    const cyrillic = firstCyrillicName(channel);
    if (cyrillic) return cyrillic;
    return transliterateToRussian(channel.name || channel.id);
  }
  return channel.name || channel.id || "Телеканал";
}
function mapCategory(categories = []) {
  for (const item of categories) {
    const mapped = CATEGORY_MAP[String(item).toLowerCase()];
    if (mapped) return mapped;
  }
  return "general";
}
function countryLabel(code) { return code === "RU" ? "Россия" : code === "AZ" ? "Азербайджан" : "Другая страна"; }
function categoryLabel(category) { return CATEGORY_LABELS[category] || CATEGORY_LABELS.general; }
function inferCountry(entry) {
  const id = String(entry.tvgId || "").toLowerCase();
  const group = String(entry.group || "").toLowerCase();
  const attrs = entry.attrs || {};
  const explicit = String(attrs["tvg-country"] || attrs["country"] || attrs["country-code"] || "").trim().toLowerCase();
  if (id.endsWith(".ru") || /^(ru|russia|россия|россия)$/.test(explicit) || /russia|росси|russian/.test(group)) return "RU";
  if (id.endsWith(".az") || /^(az|azerbaijan|azerbaijan|азербайджан)$/.test(explicit) || /azerbaijan|azərbaycan|азербайдж|azerbaijani/.test(group)) return "AZ";
  return "OTHER";
}
function streamKey(item) {
  return item.tvgId ? "id:" + item.tvgId.toLowerCase() : "name:" + normalize(item.name);
}
function getDirectory() {
  const map = new Map();
  for (const item of state.catalogue) {
    if (!item || !["RU","AZ"].includes(item.country)) continue;
    const channel = {...item, streams: [], logo: state.logos.get(item.id)?.url || "", source: "catalogue"};
    map.set(item.id.toLowerCase(), channel);
  }
  for (const entry of state.imported) {
    const id = String(entry.tvgId || "").toLowerCase();
    const detectedCountry = inferCountry(entry);
    let match = id ? map.get(id) : null;
    if (match && detectedCountry !== "OTHER" && match.country !== detectedCountry) match = null;
    if (!match && detectedCountry !== "OTHER") {
      const nameKey = normalize(entry.name);
      match = [...map.values()].find(c => c.country === detectedCountry &&
        (normalize(c.name) === nameKey || (c.alt_names || []).some(a => normalize(a) === nameKey)));
    }
    if (!match && ["RU","AZ"].includes(detectedCountry)) {
      const syntheticId = id || normalize(entry.name);
      match = {id: syntheticId, name: entry.name, alt_names: [], country: detectedCountry, categories: [],
        website:"", streams:[], logo:entry.logo || "", source:"playlist"};
      map.set(syntheticId, match);
    }
    if (!match) continue;
    match.streams.push(entry);
    if (entry.logo) match.logo = entry.logo;
    if (entry.category) match.category = entry.category;
  }
  return [...map.values()].filter(c => ["RU","AZ"].includes(c.country)).map(c => ({
    ...c,
    displayName: displayName(c),
    category: c.category || mapCategory(c.categories || []),
    website: safeUrl(c.website),
    logo: safeUrl(c.logo)
  }));
}
function getFilteredChannels() {
  const list = getDirectory().filter(channel => {
    if (state.country !== "all" && channel.country !== state.country) return false;
    if (state.category !== "all" && channel.category !== state.category) return false;
    if (state.query) {
      const terms = [channel.displayName, channel.name, channel.id, ...(channel.alt_names || [])].join(" ");
      if (!normalize(terms).includes(normalize(state.query))) return false;
    }
    return true;
  });
  if (state.sort === "country") list.sort((a,b)=>a.country.localeCompare(b.country)||a.displayName.localeCompare(b.displayName,"ru"));
  else if (state.sort === "category") list.sort((a,b)=>categoryLabel(a.category).localeCompare(categoryLabel(b.category),"ru")||a.displayName.localeCompare(b.displayName,"ru"));
  else list.sort((a,b)=>a.displayName.localeCompare(b.displayName,"ru"));
  return list;
}
function createLogo(container, url, name) {
  container.replaceChildren();
  if (url) {
    const img = document.createElement("img");
    img.src = url; img.alt = name + " — логотип"; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => { container.textContent = initials(name); }, {once:true});
    container.append(img);
  } else container.textContent = initials(name);
}
function initials(name) {
  const words = String(name || "TV").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.slice(0,2).map(w=>w[0]) : [String(name || "TV").slice(0,2)]).join("").toLocaleUpperCase("ru");
}
function buildCard(channel) {
  const node = template.content.firstElementChild.cloneNode(true);
  if (String(channel.id) === String(state.selectedId)) node.classList.add("is-selected");
  const logo = node.querySelector(".channel-card-logo");
  createLogo(logo, channel.logo, channel.displayName);
  node.querySelector(".channel-card-name").textContent = channel.displayName;
  node.querySelector(".channel-card-country").textContent = countryLabel(channel.country) + " · " + categoryLabel(channel.category);
  const stateText = node.querySelector(".channel-card-state");
  if (channel.streams.length) {
    stateText.textContent = "В эфире";
    stateText.classList.add("has-stream");
  } else stateText.textContent = channel.website ? "Сайт ↗" : "Без потока";
  node.addEventListener("click", () => selectChannel(channel.id));
  return node;
}
function renderChannels() {
  allVisible = getFilteredChannels();
  const count = allVisible.length;
  els.count.textContent = count.toLocaleString("ru-RU");
  els.allCount.textContent = getDirectory().filter(c => state.country === "all" || c.country === state.country).length.toLocaleString("ru-RU");
  els.heading.textContent = state.query ? "Результаты поиска" : state.category === "all" ? "Все каналы" : categoryLabel(state.category);
  els.grid.replaceChildren();
  const shown = allVisible.slice(0, state.visibleLimit);
  const frag = document.createDocumentFragment();
  shown.forEach(channel => frag.append(buildCard(channel)));
  els.grid.append(frag);
  els.loadMore.hidden = count <= state.visibleLimit;
  els.empty.hidden = count !== 0;
  if (count === 0 && state.isCatalogLoaded) els.message.textContent = "В этой категории пока нет записей.";
  else if (count > 0) els.message.textContent = state.isCatalogLoaded ? "Каталог обновляется из справочника каналов. Для просмотра нужен доступный поток." : "Загружаем справочник…";
}
function showMessage(message) {
  els.catalogStatus.textContent = message;
}
function updateSourceStatus() {
  const n = state.imported.length;
  els.playlistStatus.textContent = n ? n.toLocaleString("ru-RU") + " каналов подключено" : "Не подключён";
  els.sourceSummary.textContent = (n ? n + " каналов из плейлиста" : "Плейлист не подключён") + (state.activeEpgUrl ? " · EPG подключён" : "");
}
function updateCounts() {
  const directory = getDirectory();
  els.count.textContent = directory.length.toLocaleString("ru-RU");
}
async function loadCatalogue() {
  try {
    const [channelsResult, logosResult, fallbackResult] = await Promise.allSettled([
      fetch(API.channels, {cache:"no-cache"}),
      fetch(API.logos, {cache:"no-cache"}),
      fetch(FALLBACK_CHANNELS_URL, {cache:"no-cache"})
    ]);
    if (channelsResult.status !== "fulfilled" || !channelsResult.value.ok) {
      throw new Error("Не удалось получить список каналов.");
    }
    const channelsResponse = channelsResult.value;
    const logosResponse = logosResult.status === "fulfilled" ? logosResult.value : null;
    const fallbackResponse = fallbackResult.status === "fulfilled" ? fallbackResult.value : null;
    const apiChannels = await channelsResponse.json();
    const fallback = fallbackResponse?.ok ? await fallbackResponse.json() : [];
    const combined = new Map();
    for (const channel of [...fallback, ...apiChannels]) {
      if (!channel || !["RU","AZ"].includes(channel.country) || channel.is_nsfw === true || channel.closed) continue;
      if (!channel.id || !channel.name) continue;
      const key = channel.id.toLowerCase();
      const old = combined.get(key);
      combined.set(key, old ? {...old,...channel,website:channel.website || old.website} : channel);
    }
    const deduplicated = new Map();
    for (const channel of combined.values()) {
      const key = channel.country + ":" + normalize(displayName(channel));
      const old = deduplicated.get(key);
      if (!old) deduplicated.set(key, channel);
      else {
        const oldName = /[А-ЯЁа-яё]/.test(old.name || "") ? old.name : "";
        const currentName = /[А-ЯЁа-яё]/.test(channel.name || "") ? channel.name : "";
        deduplicated.set(key, {
          ...old, ...channel,
          name: oldName || currentName || channel.name || old.name,
          alt_names: [...new Set([...(old.alt_names || []), ...(channel.alt_names || []), ...(oldName && oldName !== channel.name ? [oldName] : [])])],
          website: channel.website || old.website
        });
      }
    }
    state.catalogue = [...deduplicated.values()];
    if (logosResponse?.ok) {
      const logos = await logosResponse.json();
      for (const logo of logos) {
        if (!logo.channel || !logo.url || !validWebUrl(logo.url)) continue;
        const current = state.logos.get(logo.channel);
        const score = (logo.in_use ? 100 : 0) + ((logo.tags || []).includes("horizontal") ? 8 : 0) + Math.min(10, Number(logo.width || 0) / 500);
        if (!current || score > current.score) state.logos.set(logo.channel, {url: logo.url, score});
      }
    }
    state.isCatalogLoaded = true;
    els.message.textContent = "Каталог загружен. " + state.catalogue.length.toLocaleString("ru-RU") + " каналов России и Азербайджана.";
    showMessage("Каталог обновлён");
  } catch (error) {
    try {
      const response = await fetch(FALLBACK_CHANNELS_URL);
      if (response.ok) state.catalogue = await response.json();
    } catch {}
    state.isCatalogLoaded = true;
    els.message.textContent = "Не удалось обновить внешний справочник. Показан встроенный каталог.";
    showMessage("Работаем с локальным каталогом");
  }
  renderChannels();
  updateSourceStatus();
}
function parseExtInf(line) {
  const body = line.replace(/^#EXTINF:/i, "");
  let quoted = false, splitAt = -1;
  for (let i=0;i<body.length;i++) {
    if (body[i] === '"') quoted = !quoted;
    else if (body[i] === "," && !quoted) { splitAt = i; break; }
  }
  const meta = splitAt >= 0 ? body.slice(0,splitAt) : body;
  const name = splitAt >= 0 ? body.slice(splitAt+1).trim() : "";
  const attrs = {};
  const attrRegex = /([\w-]+)="([^"]*)"/g;
  let match;
  while ((match = attrRegex.exec(meta))) attrs[match[1].toLowerCase()] = match[2];
  return {name:attrs["tvg-name"] || name || attrs["tvg-id"] || "Канал без названия",
    tvgId:attrs["tvg-id"] || "", logo:safeUrl(attrs["tvg-logo"] || ""),
    group:attrs["group-title"] || "", attrs};
}
function categoryFromGroup(group, name) {
  const text = (group + " " + name).toLowerCase();
  if (/film|movie|cinema|кино|фильм/.test(text)) return "movies";
  if (/serial|series|драма|сериал/.test(text)) return "series";
  if (/music|музык|musicbox|муз/.test(text)) return "music";
  if (/news|новост|информ|business|бизнес/.test(text)) return "news";
  if (/sport|спорт|футбол|хоккей/.test(text)) return "sports";
  return "";
}
function parseM3U(text) {
  const lines = String(text).replace(/^\uFEFF/,"").split(/\r?\n/);
  let current = null, groupHint = "", epgUrl = "";
  const result = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#EXTM3U/i.test(line)) {
      const tvg = line.match(/(?:x-tvg-url|url-tvg|tvg-url)="([^"]+)"/i);
      if (tvg && validWebUrl(tvg[1])) epgUrl = tvg[1];
    } else if (/^#EXTINF:/i.test(line)) {
      current = parseExtInf(line);
    } else if (/^#EXTGRP:/i.test(line)) {
      groupHint = line.slice(8).trim();
    } else if (!line.startsWith("#") && current) {
      if (!validWebUrl(line)) { current = null; continue; }
      const group = current.group || groupHint;
      const entry = {...current, url:line, group, category:categoryFromGroup(group,current.name)};
      entry.country = inferCountry(entry);
      result.push(entry);
      current = null; groupHint = "";
    }
  }
  return {entries:dedupeEntries(result),epgUrl};
}
function dedupeEntries(entries) {
  const map = new Map();
  for (const entry of entries) {
    const key = streamKey(entry);
    const old = map.get(key);
    if (!old) map.set(key, entry);
    else {
      if (!old.logo && entry.logo) old.logo = entry.logo;
      if (!old.group && entry.group) old.group = entry.group;
      if (!old.category && entry.category) old.category = entry.category;
      old.alternates = [...(old.alternates || []), entry.url];
    }
  }
  return [...map.values()];
}
function addPlaylist(text) {
  const {entries,epgUrl} = parseM3U(text);
  if (!entries.length) throw new Error("В плейлисте не найдено ни одного канала с корректной ссылкой.");
  const merged = new Map(state.imported.map(item => [streamKey(item),item]));
  for (const entry of entries) {
    const key = streamKey(entry);
    const old = merged.get(key);
    if (old) {
      if (!old.logo && entry.logo) old.logo = entry.logo;
      if (!old.category && entry.category) old.category = entry.category;
      if (entry.url && old.url !== entry.url) old.alternates = [...new Set([...(old.alternates || []),entry.url])];
    } else merged.set(key,entry);
  }
  state.imported = [...merged.values()];
  saveStoredStreams();
  if (!state.activeEpgUrl && epgUrl) {
    state.activeEpgUrl = epgUrl; els.epgUrl.value = epgUrl;
    localStorage.setItem(STORAGE.epgUrl, epgUrl);
  }
  state.visibleLimit = 90;
  renderChannels();
  updateSourceStatus();
  return entries.length;
}
async function importPlaylistFile(file) {
  const text = await file.text();
  const count = addPlaylist(text);
  showMessage("Добавлено " + count + " записей из " + file.name);
  if (state.country === "all") {
    const first = getFilteredChannels().find(c=>c.streams.length);
    if (first) selectChannel(first.id);
  }
}
async function importPlaylistUrl() {
  const url = safeUrl(els.playlistUrl.value.trim());
  if (!url) return showMessage("Введите корректную ссылку HTTP или HTTPS.");
  const button = $("#addPlaylistUrl");
  button.disabled = true; button.textContent = "Загрузка…";
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("HTTP " + response.status);
    const count = addPlaylist(await response.text());
    showMessage("Добавлено " + count + " каналов из плейлиста");
    els.playlistUrl.value = "";
  } catch (error) {
    showMessage("Не удалось загрузить плейлист. Сервер мог запретить CORS; скачайте M3U и выберите файл.");
  } finally { button.disabled = false; button.textContent = "Подключить"; }
}
function parseXmltvDate(value) {
  const m = String(value || "").match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?/);
  if (!m) return NaN;
  const [,y,mo,d,h,mi,s,sign,oh,om] = m;
  const utc = Date.UTC(+y,+mo-1,+d,+h,+mi,+s);
  const offset = sign ? (sign === "+" ? 1 : -1) * (+oh*60 + +om) : 0;
  return utc - offset*60000;
}
function parseXmltv(xml) {
  const doc = new DOMParser().parseFromString(xml,"application/xml");
  if (doc.querySelector("parsererror")) throw new Error("XMLTV файл повреждён или имеет неверный формат.");
  const programs = new Map();
  for (const node of doc.querySelectorAll("programme")) {
    const id = node.getAttribute("channel");
    const start = parseXmltvDate(node.getAttribute("start"));
    const end = parseXmltvDate(node.getAttribute("stop"));
    if (!id || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const titleNode = node.querySelector("title");
    const descNode = node.querySelector("desc");
    const categoryNode = node.querySelector("category");
    const item = {start,end,title:titleNode?.textContent?.trim() || "Передача без названия",
      description:descNode?.textContent?.trim() || "", category:categoryNode?.textContent?.trim() || ""};
    if (!programs.has(id)) programs.set(id,[]);
    programs.get(id).push(item);
  }
  for (const list of programs.values()) list.sort((a,b)=>a.start-b.start);
  return programs;
}
function formatTime(time) {
  return new Intl.DateTimeFormat("ru-RU",{hour:"2-digit",minute:"2-digit"}).format(new Date(time));
}
function renderProgram(channel, status = "") {
  const ids = [...new Set([String(channel?.id || ""), ...(channel?.streams || []).map(stream => String(stream.tvgId || ""))].filter(Boolean))];
  const list = ids.map(id => state.epgPrograms.get(id)).find(Boolean) || [];
  const now = Date.now();
  const current = list.find(p=>p.start <= now && p.end > now);
  const next = list.find(p=>p.start >= (current ? current.end : now));
  if (current) {
    els.nowTitle.textContent = current.title;
    els.nowDescription.textContent = current.description || current.category || "Описание передачи не предоставлено.";
    els.nowTime.textContent = formatTime(current.start) + "–" + formatTime(current.end);
    els.progress.style.width = Math.max(0,Math.min(100,((now-current.start)/(current.end-current.start))*100)) + "%";
  } else {
    els.nowTitle.textContent = "Нет данных программы";
    els.nowDescription.textContent = "Для этого канала в подключённом EPG нет текущей передачи.";
    els.nowTime.textContent = "—";
    els.progress.style.width = "0%";
  }
  if (next) {
    els.nextTitle.textContent = next.title;
    els.nextDescription.textContent = next.description || next.category || "Описание передачи не предоставлено.";
    els.nextTime.textContent = formatTime(next.start) + "–" + formatTime(next.end);
  } else {
    els.nextTitle.textContent = "Следующая передача не найдена";
    els.nextDescription.textContent = "В загруженном расписании нет следующей записи.";
    els.nextTime.textContent = "—";
  }
  els.epgStatus.textContent = status || (list.length ? "Расписание загружено · " + list.length + " записей" : "Для этого канала нет совпадений в EPG.");
}
async function loadGuideIndex() {
  if (state.guideIndexLoaded) return;
  state.guideIndexLoaded = true;
  try {
    const response = await fetch(API.guides, {cache:"no-cache"});
    if (!response.ok) return;
    const guides = await response.json();
    for (const item of guides) {
      if (!item.channel || !Array.isArray(item.sources)) continue;
      const source = item.sources.find(s => s.format && /xml/i.test(s.format) && validWebUrl(s.url));
      if (source && !state.guideIndex.has(item.channel)) state.guideIndex.set(item.channel,source.url);
    }
  } catch {}
}
async function fetchEpgUrl(url) {
  if (state.guideCache.has(url)) return state.guideCache.get(url);
  const response = await fetch(url,{cache:"no-cache"});
  if (!response.ok) throw new Error("EPG HTTP " + response.status);
  let text;
  if (url.toLowerCase().endsWith(".gz") || (response.headers.get("content-type") || "").includes("gzip")) {
    if (!("DecompressionStream" in window)) throw new Error("Браузер не умеет распаковывать GZIP. Загрузите XMLTV-файл без сжатия.");
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    text = await new Response(stream).text();
  } else text = await response.text();
  const parsed = parseXmltv(text);
  state.guideCache.set(url,parsed);
  return parsed;
}
async function loadEpgForChannel(channel) {
  if (!channel) return;
  const tvgIds = [...new Set([String(channel.id || ""), ...(channel.streams || []).map(stream => String(stream.tvgId || ""))].filter(Boolean))];
  if (state.activeEpgUrl) {
    try {
      state.epgPrograms = await fetchEpgUrl(state.activeEpgUrl);
      renderProgram(channel,"Телепрограмма подключена");
      return;
    } catch (error) {
      renderProgram(channel,"Не удалось загрузить EPG по ссылке. Проверьте CORS или загрузите XMLTV-файл.");
      return;
    }
  }
  renderProgram(channel,"Ищем общедоступный источник телепрограммы…");
  await loadGuideIndex();
  const guideId = tvgIds.find(id => state.guideIndex.has(id));
  const url = guideId ? state.guideIndex.get(guideId) : "";
  if (!url) {
    renderProgram(channel,"Для этого канала не найден общедоступный XMLTV-источник. Подключите EPG своего провайдера.");
    return;
  }
  try {
    state.epgPrograms = await fetchEpgUrl(url);
    renderProgram(channel,"Телепрограмма загружена из источника EPG");
  } catch {
    renderProgram(channel,"Источник телепрограммы найден, но сервер не разрешил загрузить его в браузере. Загрузите XMLTV-файл провайдера.");
  }
}
async function loadEpgFile(file) {
  try {
    let xml;
    if (file.name.toLowerCase().endsWith(".gz")) {
      if (!("DecompressionStream" in window)) throw new Error("Этот браузер не поддерживает GZIP.");
      const stream = new Blob([await file.arrayBuffer()]).stream().pipeThrough(new DecompressionStream("gzip"));
      xml = await new Response(stream).text();
    } else xml = await file.text();
    state.epgPrograms = parseXmltv(xml);
    state.activeEpgUrl = "";
    localStorage.removeItem(STORAGE.epgUrl);
    updateSourceStatus();
    const channel = getDirectory().find(c=>String(c.id)===String(state.selectedId));
    if (channel) renderProgram(channel,"XMLTV-файл загружен · " + state.epgPrograms.size + " каналов");
    showMessage("Телепрограмма загружена из файла");
  } catch (error) { showMessage(error.message || "Не удалось прочитать XMLTV-файл."); }
}
async function loadEpgFromUrl() {
  const url = safeUrl(els.epgUrl.value.trim());
  if (!url) return showMessage("Введите корректную ссылку на XMLTV.");
  const button = $("#loadEpgUrl");
  button.disabled = true; button.textContent = "Загрузка…";
  try {
    const parsed = await fetchEpgUrl(url);
    state.epgPrograms = parsed;
    state.activeEpgUrl = url;
    localStorage.setItem(STORAGE.epgUrl,url);
    updateSourceStatus();
    const channel = getDirectory().find(c=>String(c.id)===String(state.selectedId));
    if (channel) renderProgram(channel,"Телепрограмма подключена · " + parsed.size + " каналов");
    showMessage("Телепрограмма подключена");
  } catch {
    showMessage("Не удалось загрузить EPG по ссылке. Возможно, сервер запрещает CORS; загрузите XMLTV-файл.");
  } finally { button.disabled = false; button.textContent = "Загрузить"; }
}
function stopPlayer() {
  if (state.currentHls) { state.currentHls.destroy(); state.currentHls = null; }
  els.video.pause();
  els.video.removeAttribute("src");
  els.video.load();
  els.videoStage.classList.remove("is-playing");
  els.playerError.hidden = true;
}
function setPlayerError(title, detail) {
  els.playerError.hidden = false;
  els.playerError.replaceChildren();
  const strong = document.createElement("strong"); strong.textContent = title;
  const p = document.createElement("p"); p.textContent = detail;
  els.playerError.append(strong,p);
  els.videoStage.classList.remove("is-playing");
}
async function playStream(entry, channel) {
  stopPlayer();
  state.currentStream = entry;
  els.placeholderTitle.textContent = "Подключаем эфир…";
  els.placeholderCopy.textContent = "Ожидаем ответ видеопотока.";
  els.placeholder.hidden = false;
  els.playerStatus.textContent = "ПОДКЛЮЧЕНИЕ";
  const url = safeUrl(entry.url);
  if (!url) return setPlayerError("Неверная ссылка", "В плейлисте указан недопустимый URL.");
  const isHls = /\.m3u8(?:$|\?)/i.test(url) || /mpegurl/i.test(entry.attrs?.type || "");
  if (isHls && window.Hls && Hls.isSupported()) {
    const hls = new Hls({enableWorker:true,lowLatencyMode:false,backBufferLength:30});
    state.currentHls = hls;
    hls.loadSource(url);
    hls.attachMedia(els.video);
    hls.on(Hls.Events.MANIFEST_PARSED, async () => {
      try { await els.video.play(); els.videoStage.classList.add("is-playing"); els.playerStatus.textContent="ПРЯМОЙ ЭФИР"; }
      catch { setPlayerError("Нажмите воспроизведение", "Браузер не разрешил автоматический запуск. Нажмите Play в плеере."); }
    });
    hls.on(Hls.Events.ERROR, (_event,data) => {
      if (data.fatal) {
        const reason = data.type === Hls.ErrorTypes.NETWORK_ERROR
          ? "Сервер не отдал поток. Возможны недоступность ссылки, ограничения вещателя или запрет CORS."
          : "Браузер не смог декодировать поток. Проверьте ссылку у своего провайдера.";
        setPlayerError("Эфир недоступен", reason);
        els.playerStatus.textContent = "НЕТ СОЕДИНЕНИЯ";
      }
    });
  } else {
    els.video.src = url;
    els.video.load();
    try { await els.video.play(); els.videoStage.classList.add("is-playing"); els.playerStatus.textContent="ПРЯМОЙ ЭФИР"; }
    catch {
      els.videoStage.classList.add("is-playing");
      els.playerStatus.textContent = "ГОТОВ К ПРОСМОТРУ";
      els.placeholder.hidden = true;
      els.video.controls = true;
    }
  }
}
function selectChannel(id) {
  const channel = getDirectory().find(item => String(item.id) === String(id));
  if (!channel) return;
  state.selectedId = channel.id;
  const title = channel.displayName;
  els.playerName.textContent = title;
  els.playerMeta.textContent = countryLabel(channel.country) + " · " + categoryLabel(channel.category);
  createLogo(els.playerLogo,channel.logo,title);
  els.officialLink.hidden = !channel.website;
  if (channel.website) els.officialLink.href = channel.website;
  els.playerError.hidden = true;
  if (channel.streams.length) {
    playStream(channel.streams[0],channel);
  } else {
    stopPlayer();
    els.placeholderTitle.textContent = title;
    els.placeholderCopy.textContent = channel.website
      ? "Прямой поток не добавлен. Откройте официальный сайт вещателя."
      : "Для этого канала пока нет доступного источника вещания.";
    els.placeholder.hidden = false;
    els.playerStatus.textContent = channel.website ? "ОФИЦИАЛЬНЫЙ ИСТОЧНИК" : "ПОТОК НЕ ДОБАВЛЕН";
  }
  renderChannels();
  loadEpgForChannel(channel);
}
function openSources() {
  if (!els.sourcesDialog.open) els.sourcesDialog.showModal();
  els.epgUrl.value = state.activeEpgUrl;
  updateSourceStatus();
}
function initEvents() {
  document.querySelectorAll(".country-button").forEach(button => button.addEventListener("click",() => {
    document.querySelectorAll(".country-button").forEach(b=>b.classList.toggle("is-active",b===button));
    state.country=button.dataset.country; state.visibleLimit=90; renderChannels();
  }));
  document.querySelectorAll(".category-button").forEach(button => button.addEventListener("click",() => {
    document.querySelectorAll(".category-button").forEach(b=>b.classList.toggle("is-active",b===button));
    state.category=button.dataset.category; state.visibleLimit=90; renderChannels();
  }));
  els.search.addEventListener("input",event=>{state.query=event.target.value;state.visibleLimit=90;renderChannels();});
  $("#sortSelect").addEventListener("change",event=>{state.sort=event.target.value;renderChannels();});
  els.loadMore.addEventListener("click",()=>{state.visibleLimit+=90;renderChannels();});
  $("#sourcesToggle").addEventListener("click",openSources);
  $("#quickAddPlaylist").addEventListener("click",openSources);
  $("#doneSources").addEventListener("click",()=>els.sourcesDialog.close());
  $("#playlistFile").addEventListener("change",async event=>{const file=event.target.files?.[0];if(file){try{await importPlaylistFile(file);}catch(e){showMessage(e.message);}event.target.value="";}});
  $("#addPlaylistUrl").addEventListener("click",importPlaylistUrl);
  $("#epgFile").addEventListener("change",async event=>{const file=event.target.files?.[0];if(file)await loadEpgFile(file);event.target.value="";});
  $("#loadEpgUrl").addEventListener("click",loadEpgFromUrl);
  $("#clearPlaylist").addEventListener("click",()=>{
    state.imported=[];saveStoredStreams();renderChannels();
    showMessage("Добавленные каналы удалены из этого браузера.");
  });
  els.volume.addEventListener("input",event=>{els.video.volume=Number(event.target.value);els.video.muted=Number(event.target.value)===0;});
  els.video.volume=Number(els.volume.value);
  els.mute.addEventListener("click",()=>{
    els.video.muted=!els.video.muted;
    els.mute.title=els.video.muted?"Включить звук":"Выключить звук";
    els.mute.setAttribute("aria-label",els.mute.title);
  });
  $("#fullscreenButton").addEventListener("click",()=>{
    const target=els.videoStage;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else target.requestFullscreen?.();
  });
  els.video.addEventListener("playing",()=>{els.playerStatus.textContent="ПРЯМОЙ ЭФИР";els.videoStage.classList.add("is-playing");});
  els.video.addEventListener("error",()=>{if(state.currentStream)setPlayerError("Эфир недоступен","Видеофайл или поток не поддерживается браузером либо недоступен из вашей сети.");});
  document.addEventListener("keydown",event=>{
    if (event.key==="/" && !["INPUT","TEXTAREA"].includes(document.activeElement.tagName)) {event.preventDefault();els.search.focus();}
    if (event.key==="Escape" && els.sourcesDialog.open) els.sourcesDialog.close();
  });
}
function initClock() {
  const date = new Intl.DateTimeFormat("ru-RU",{weekday:"long",day:"numeric",month:"long"}).format(new Date());
  els.programmeDate.textContent = date.charAt(0).toLocaleUpperCase("ru")+date.slice(1);
  setInterval(()=>{
    if (!state.selectedId) return;
    const channel = getDirectory().find(c=>String(c.id)===String(state.selectedId));
    if (channel) renderProgram(channel,els.epgStatus.textContent);
  },30000);
}
async function init() {
  initEvents();
  initClock();
  els.epgUrl.value = state.activeEpgUrl;
  updateSourceStatus();
  await loadCatalogue();
  if (state.selectedId) selectChannel(state.selectedId);
  else {
    const first = getDirectory().find(c=>c.country==="AZ") || getDirectory()[0];
    if (first) selectChannel(first.id);
  }
}
init();
