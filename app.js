// ==========================================
// 🌟 CONFIGURAÇÃO DOS LINKS 🌟
const URL_BR = "https://iptv-org.github.io/iptv/countries/br.m3u";
const URL_GLOBAL = "https://iptv-org.github.io/iptv/index.m3u";
// ==========================================

const video = document.getElementById('video');
const channelList = document.getElementById('channelList');
const searchInput = document.getElementById('search');
const countryFilter = document.getElementById('countryFilter');
const nowPlayingText = document.getElementById('nowPlayingText');
const fsBtn = document.getElementById('fsBtn');
const playerSection = document.getElementById('playerSection');
const headerEl = document.querySelector('header');
const nowPlayingEl = document.getElementById('nowPlaying');
const playerWrapper = document.getElementById('playerWrapper');

let channels = [];
let currentHls = null;
let isFullscreen = false;

// Controle de estado
let isGlobalLoaded = false;
let carregandoGlobal = false;

// ---- Bandeiras e Nomes ----
function getFlagEmoji(countryCode) {
  if (!countryCode || countryCode === '??') return '🏳️';
  const codePoints = countryCode.toUpperCase().split('').map(char => 127397 + char.charCodeAt());
  return String.fromCodePoint(...codePoints);
}

function getCountryName(code) {
  try {
    const regionNames = new Intl.DisplayNames(['pt'], { type: 'region' });
    const name = regionNames.of(code);
    if (name && name !== code) return name;
  } catch (e) {}
  const fallback = { 'BR': 'Brasil', 'PT': 'Portugal', 'US': 'Estados Unidos', 'AR': 'Argentina' };
  return fallback[code] || code;
}

// ---- Parser M3U ----
function parseM3U(text) {
  const lines = text.split(/\r?\n/);
  const result = [];
  let current = {};

  for (let line of lines) {
    line = line.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const parts = line.split(',');
      const name = parts.pop().trim() || 'Sem nome';
      const logo = (line.match(/tvg-logo="([^"]*)"/) || [])[1] || '';
      const group = (line.match(/group-title="([^"]*)"/) || [])[1] || 'Geral';
      let country = (line.match(/tvg-country="([^"]*)"/) || [])[1] || '';
      const tvgId = (line.match(/tvg-id="([^"]*)"/) || [])[1] || '';
      
      if (!country && tvgId.includes('.')) country = tvgId.split('.').pop();
      country = country.replace(/[^a-zA-Z]/g, '').toUpperCase().substring(0, 2);
      if (country.length < 2) country = '??'; 

      current = { name, logo, group, country };
    } else if (!line.startsWith('#')) {
      if (current.name) {
        current.url = line;
        result.push(current);
        current = {};
      }
    }
  }
  return result;
}

// ---- Carregar Playlist ----
async function loadPlaylist(url, isGlobal = false) {
  carregandoGlobal = isGlobal;
  
  if (isGlobal) {
    channelList.innerHTML = '<p class="hint">🌍 Baixando canais do mundo todo... Aguarde.</p>';
    countryFilter.disabled = true; // Bloqueia o select enquanto baixa
  } else {
    channelList.innerHTML = '<p class="hint">Carregando canais do Brasil...</p>';
    countryFilter.innerHTML = '<option value="BR">🇧🇷 Carregando...</option>';
  }
  
  try {
    let response = await fetch(url);
    if (!response.ok) throw new Error("Erro no acesso direto");
    let text = await response.text();

    channels = parseM3U(text).filter(c => c.url && c.url.includes('.m3u8'));
    if (channels.length === 0) throw new Error("Nenhum canal .m3u8 encontrado.");

    if (isGlobal) {
      isGlobalLoaded = true;
    }

    populateCountries();
    
    // Se for o carregamento inicial (Brasil), define o filtro para BR
    if (!isGlobal) {
      countryFilter.value = 'BR';
    }
    
    applyFilters();
    nowPlayingText.textContent = `Playlist carregada: ${channels.length} canais`;
    
  } catch (err) {
    console.log("Erro. Tentando proxy...");
    try {
      const proxied = 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url);
      const proxyRes = await fetch(proxied);
      if (!proxyRes.ok) throw new Error("Proxy falhou");
      const text = await proxyRes.text();
      
      channels = parseM3U(text).filter(c => c.url && c.url.includes('.m3u8'));
      if (isGlobal) isGlobalLoaded = true;
      
      populateCountries();
      if (!isGlobal) countryFilter.value = 'BR';
      
      applyFilters();
      nowPlayingText.textContent = `Playlist carregada: ${channels.length} canais`;
      
    } catch (proxyErr) {
      channelList.innerHTML = `<p class="hint" style="color: #ff6b6b;">Erro ao carregar. Verifique sua internet.</p>`;
      if (isGlobal) countryFilter.disabled = false;
    }
  } finally {
    carregandoGlobal = false;
    countryFilter.disabled = false;
  }
}

// ---- Preencher Dropdown ----
function populateCountries() {
  countryFilter.innerHTML = '';
  
  if (!isGlobalLoaded) {
    // Modo Rápido (Só Brasil)
    countryFilter.innerHTML += '<option value="BR">🇧🇷 Brasil</option>';
    countryFilter.innerHTML += '<option value="load_global">🌍 ⬇️ Baixar Resto do Mundo...</option>';
  } else {
    // Modo Global
    countryFilter.innerHTML += '<option value="all">🌍 Todos os Países</option>';
    const uniqueCountries = [...new Set(channels.map(c => c.country))].filter(c => c !== '??');

    const countryList = uniqueCountries.map(code => ({
      code: code, name: getCountryName(code), flag: getFlagEmoji(code)
    }));

    countryList.sort((a, b) => a.name.localeCompare(b.name));

    countryList.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.code;
      opt.textContent = `${item.flag} ${item.name}`; 
      countryFilter.appendChild(opt);
    });
  }
}

// ---- Renderizar Lista ----
function renderChannels(list) {
  if (!list.length) {
    channelList.innerHTML = '<p class="hint">Nenhum canal encontrado com este filtro.</p>';
    return;
  }
  channelList.innerHTML = '';
  const frag = document.createDocumentFragment();

  list.forEach(ch => {
    const item = document.createElement('div');
    item.className = 'channel-item';
    item.innerHTML = `
      <img src="${ch.logo || 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='}" onerror="this.style.visibility='hidden'" alt="" />
      <span>${ch.name}</span>
    `;
    item.addEventListener('click', () => {
      document.querySelectorAll('.channel-item').forEach(el => el.classList.remove('active'));
      item.classList.add('active');
      playChannel(ch);
    });
    frag.appendChild(item);
  });
  channelList.appendChild(frag);
}

// ---- Reproduzir ----
function playChannel(ch) {
  nowPlayingText.textContent = `▶ Tentando: ${ch.name}`;
  if (currentHls) { currentHls.destroy(); currentHls = null; }
  video.pause();
  video.removeAttribute('src');
  video.load();

  if (Hls.isSupported()) {
    const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
    hls.loadSource(ch.url);
    hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      nowPlayingText.textContent = `▶ Assistindo: ${ch.name}`;
      video.play().catch(() => {});
    });
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) nowPlayingText.textContent = `⚠ Falha ao carregar`;
    });
    currentHls = hls;
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = ch.url;
    video.play().catch(() => {});
    nowPlayingText.textContent = `▶ Assistindo: ${ch.name}`;
  }
}

// ---- Filtro ----
function applyFilters() {
  if (countryFilter.value === 'load_global') return; // Ignora se for a opção de baixar

  const termo = searchInput.value.toLowerCase();
  const paisSelecionado = countryFilter.value;

  const filtered = channels.filter(c => {
    const matchTexto = c.name.toLowerCase().includes(termo) || c.group.toLowerCase().includes(termo);
    const matchPais = (paisSelecionado === 'all') || (c.country === paisSelecionado);
    return matchTexto && matchPais;
  });
  renderChannels(filtered);
}

// ---- Eventos ----
searchInput.addEventListener('input', applyFilters);

countryFilter.addEventListener('change', (e) => {
  if (e.target.value === 'load_global') {
    // Se o usuário escolheu baixar o mundo todo
    loadPlaylist(URL_GLOBAL, true);
  } else {
    // Filtro normal
    applyFilters();
  }
});

// ---- Tela Cheia ----
fsBtn.addEventListener('click', () => {
  isFullscreen = !isFullscreen;
  if (isFullscreen) {
    fsBtn.textContent = '✖';
    headerEl.style.display = 'none';
    channelList.style.display = 'none';
    playerSection.style.position = 'fixed';
    playerSection.style.top = '0';
    playerSection.style.left = '0';
    playerSection.style.width = '100vw';
    playerSection.style.height = '100vh';
    playerSection.style.zIndex = '99999';
    playerSection.style.background = '#000';

    playerWrapper.style.width = '100vw';
    playerWrapper.style.height = '100vh';
    playerWrapper.style.maxWidth = 'none';
    playerWrapper.style.padding = '0';
    playerWrapper.style.margin = '0';
    playerWrapper.style.display = 'flex';
    playerWrapper.style.flexDirection = 'column';
    playerWrapper.style.justifyContent = 'center';

    video.style.width = '100vw';
    video.style.height = '100vh';
    video.style.maxHeight = 'none';
    video.style.borderRadius = '0';
    video.style.objectFit = 'contain';

    nowPlayingEl.style.position = 'absolute';
    nowPlayingEl.style.top = '15px';
    nowPlayingEl.style.right = '15px';
    nowPlayingEl.style.background = 'rgba(79, 70, 229, 0.8)';
    nowPlayingEl.style.border = 'none';
    nowPlayingEl.style.zIndex = '100000';
    nowPlayingEl.style.padding = '8px 12px';
    nowPlayingEl.style.borderRadius = '8px';
    nowPlayingText.style.display = 'none'; 
    
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } else {
    fsBtn.textContent = '⛶';
    headerEl.style.display = '';
    channelList.style.display = '';
    playerSection.style.position = '';
    playerSection.style.top = '';
    playerSection.style.left = '';
    playerSection.style.width = '';
    playerSection.style.height = '';
    playerSection.style.zIndex = '';
    playerSection.style.background = '';
    playerWrapper.style.width = '';
    playerWrapper.style.height = '';
    playerWrapper.style.maxWidth = '';
    playerWrapper.style.padding = '';
    playerWrapper.style.margin = '';
    playerWrapper.style.display = '';
    playerWrapper.style.flexDirection = '';
    playerWrapper.style.justifyContent = '';
    video.style.width = '';
    video.style.height = '';
    video.style.maxHeight = '';
    video.style.borderRadius = '';
    video.style.objectFit = '';
    nowPlayingEl.style.position = '';
    nowPlayingEl.style.top = '';
    nowPlayingEl.style.right = '';
    nowPlayingEl.style.background = '';
    nowPlayingEl.style.border = '';
    nowPlayingEl.style.zIndex = '';
    nowPlayingEl.style.padding = '';
    nowPlayingEl.style.borderRadius = '';
    nowPlayingText.style.display = '';
    if (screen.orientation && screen.orientation.unlock) {
      screen.orientation.unlock();
    }
  }
});

// ---- Iniciar (Carrega Brasil Rápido) ----
loadPlaylist(URL_BR, false);