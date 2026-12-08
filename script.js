/* =========================================================
   SongSpace – búsqueda y reproducción con la API de YouTube
   ========================================================= */

// 1) Pega aquí tu API key de YouTube Data API v3
const API_KEY = "AIzaSyA2wSb4p_T7tQ_3vp7KUwxKEvgZ6JR3hnQ";

const MAX_RESULTS = 10;
const HISTORY_KEY = "songspace_history";
const HISTORY_MAX = 8;

// ---------- Elementos del DOM ----------
const $input   = document.getElementById("searchInput");
const $status  = document.getElementById("status");
const $results = document.getElementById("results");
const $history = document.getElementById("history");
const $title   = document.getElementById("nowTitle");
const $channel = document.getElementById("nowChannel");
const $btnPlay = document.getElementById("btnPlay");
const $btnPrev = document.getElementById("btnPrev");
const $btnNext = document.getElementById("btnNext");

// ---------- Estado ----------
let player = null;
let playerReady = false;
let pendingTrack = null;   // canción pedida antes de que cargue el reproductor
let queue = [];            // lista actual (resultados o historial)
let currentIndex = -1;

// ---------- Utilidades ----------
function decodeHtml(text) {
  const el = document.createElement("textarea");
  el.innerHTML = text;
  return el.value;
}

function setStatus(msg, isError = false) {
  $status.textContent = msg;
  $status.classList.toggle("error", isError);
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

function saveHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    /* almacenamiento no disponible: se ignora */
  }
}

function addToHistory(track) {
  const list = loadHistory().filter(t => t.id !== track.id);
  list.unshift(track);
  saveHistory(list.slice(0, HISTORY_MAX));
  renderList($history, loadHistory(), "history");
}

// ---------- Render de listas ----------
function renderList($ul, tracks, source) {
  $ul.innerHTML = "";
  tracks.forEach((track, index) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "item";
    btn.dataset.id = track.id;

    const img = document.createElement("img");
    img.src = track.thumb;
    img.alt = "";
    img.loading = "lazy";

    const txt = document.createElement("span");
    txt.className = "txt";

    const t = document.createElement("span");
    t.className = "t";
    t.textContent = track.title;

    const ch = document.createElement("span");
    ch.className = "ch";
    ch.textContent = track.channel;

    txt.append(t, ch);
    btn.append(img, txt);
    btn.addEventListener("click", () => playFromList(tracks, index));

    li.appendChild(btn);
    $ul.appendChild(li);
  });
  highlightCurrent();
}

function highlightCurrent() {
  const currentId = queue[currentIndex]?.id;
  document.querySelectorAll(".item").forEach(el => {
    el.classList.toggle("activo", el.dataset.id === currentId);
  });
}

// ---------- Búsqueda ----------
let currentResults = [];

async function searchMusic(query) {
  if (!query.trim()) return;

  if (API_KEY != "AIzaSyA2wSb4p_T7tQ_3vp7KUwxKEvgZ6JR3hnQ") {
    setStatus("Falta la API key", true);
    return;
  }

  setStatus("Buscando...");
  $results.innerHTML = "";

  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoCategoryId: "10",      // categoría Música
    videoEmbeddable: "true",    // solo videos que se pueden reproducir aquí
    maxResults: String(MAX_RESULTS),
    q: query,
    key: API_KEY
  });

  try {
    const res = await fetch("https://www.googleapis.com/youtube/v3/search?" + params);
    const data = await res.json();

    if (!res.ok) {
      const reason = data.error?.errors?.[0]?.reason;
      if (reason === "quotaExceeded") {
        throw new Error("Se agotó la cuota diaria de la API. Intenta mañana.");
      }
      throw new Error(data.error?.message || "Error al consultar YouTube");
    }

    currentResults = (data.items || []).map(item => ({
      id: item.id.videoId,
      title: decodeHtml(item.snippet.title),
      channel: decodeHtml(item.snippet.channelTitle),
      thumb: item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url
    }));

    if (currentResults.length === 0) {
      setStatus("No se encontraron resultados.");
      return;
    }

    setStatus("");
    renderList($results, currentResults, "results");
  } catch (err) {
    setStatus(err.message, true);
  }
}

$input.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    searchMusic($input.value);
  }
});

// ---------- Reproductor (YouTube IFrame API) ----------
const apiScript = document.createElement("script");
apiScript.src = "https://www.youtube.com/iframe_api";
document.head.appendChild(apiScript);

window.onYouTubeIframeAPIReady = function () {
  player = new YT.Player("player", {
    width: "100%",
    height: "100%",
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: () => {
        playerReady = true;
        if (pendingTrack) {
          player.loadVideoById(pendingTrack.id);
          pendingTrack = null;
        }
      },
      onStateChange: onPlayerStateChange,
      onError: () => nextTrack()   // si un video falla, pasa al siguiente
    }
  });
};

function onPlayerStateChange(e) {
  if (e.data === YT.PlayerState.PLAYING) {
    $btnPlay.textContent = "⏸";
  } else if (e.data === YT.PlayerState.PAUSED) {
    $btnPlay.textContent = "▶";
  } else if (e.data === YT.PlayerState.ENDED) {
    $btnPlay.textContent = "▶";
    nextTrack();
  }
}

function playFromList(list, index) {
  queue = list;
  currentIndex = index;
  playTrack(queue[currentIndex]);
}

function playTrack(track) {
  if (!track) return;

  $title.textContent = track.title;
  $channel.textContent = track.channel;
  addToHistory(track);
  highlightCurrent();

  if (playerReady) {
    player.loadVideoById(track.id);
  } else {
    pendingTrack = track;
  }
}

function nextTrack() {
  if (queue.length === 0) return;
  currentIndex = (currentIndex + 1) % queue.length;
  playTrack(queue[currentIndex]);
}

function prevTrack() {
  if (queue.length === 0) return;
  currentIndex = (currentIndex - 1 + queue.length) % queue.length;
  playTrack(queue[currentIndex]);
}

function togglePlay() {
  if (!playerReady || currentIndex < 0) return;
  const state = player.getPlayerState();
  if (state === YT.PlayerState.PLAYING) {
    player.pauseVideo();
  } else {
    player.playVideo();
  }
}

$btnPlay.addEventListener("click", togglePlay);
$btnNext.addEventListener("click", nextTrack);
$btnPrev.addEventListener("click", prevTrack);

// ---------- Inicio ----------
renderList($history, loadHistory(), "history");
