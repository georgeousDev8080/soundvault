// ============================================================
//  SoundVault — Main Application
// ============================================================

'use strict';

// ─── Supabase Client ──────────────────────────────────────────
const { createClient } = supabase;
let sb; // supabase client, initialized after DOM load

// ─── State ───────────────────────────────────────────────────
const state = {
  user: null,
  songs: [],
  filteredSongs: [],
  currentIndex: -1,
  isPlaying: false,
  isShuffle: false,
  isRepeat: false,      // 'none' | 'one' | 'all'
  repeatMode: 'none',
  viewMode: 'grid',     // 'grid' | 'list'
  currentView: 'library',
  shuffleQueue: [],
  volume: 0.8,
  searchQuery: '',
  sortBy: 'date_desc',
  uploadFile: null,
  coverFile: null,
  isUploading: false,
  pendingDeleteId: null,
};

// ─── DOM Refs ─────────────────────────────────────────────────
const dom = {};

function cacheDom() {
  const ids = [
    'auth-screen','app-screen',
    'login-form','register-form',
    'login-tab','register-tab',
    'login-email','login-password','login-error','login-btn',
    'register-email','register-password','register-password2',
    'register-error','register-btn',
    'user-avatar','user-email',
    'library-view','upload-view',
    'nav-library','nav-upload',
    'song-count',
    'search-input','sort-select',
    'view-grid-btn','view-list-btn',
    'songs-container',
    'upload-zone','audio-file-input',
    'selected-file','selected-file-name','selected-file-size','remove-file-btn',
    'upload-fields',
    'song-title-input','song-artist-input',
    'cover-preview','cover-file-input','cover-img',
    'upload-progress-wrap','progress-bar-fill','progress-pct',
    'upload-btn',
    'player-cover-img','player-song-title','player-song-artist',
    'btn-shuffle','btn-prev','btn-play-pause','btn-next','btn-repeat',
    'play-icon','pause-icon',
    'progress-track','progress-fill','progress-thumb',
    'time-current','time-total',
    'volume-track','volume-fill',
    'toast-container',
    'delete-modal','modal-song-name','confirm-delete-btn','cancel-delete-btn',
    'mobile-nav-library','mobile-nav-upload','mobile-nav-logout',
    'btn-logout',
    'play-all-btn','shuffle-all-btn',
  ];
  ids.forEach(id => {
    const key = id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    dom[key] = document.getElementById(id);
  });
}

// ─── Audio Element ────────────────────────────────────────────
const audio = new Audio();
audio.preload = 'metadata';
audio.volume = state.volume;

// ─── Init ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Check config
  if (!SUPABASE_URL || SUPABASE_URL === 'YOUR_SUPABASE_URL_HERE') {
    document.body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;font-family:monospace;color:#f0f;background:#08080f;">
        <div>
          <h2>⚠️ Configure Supabase</h2>
          <p style="margin-top:12px;color:#aaa">Open <code>config.js</code> and add your Supabase URL and anon key.</p>
        </div>
      </div>`;
    return;
  }

  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  cacheDom();
  bindEvents();
  checkAuth();
});

// ─── Auth Check ───────────────────────────────────────────────
async function checkAuth() {
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    state.user = session.user;
    showApp();
  } else {
    showAuth();
  }

  sb.auth.onAuthStateChange((_event, session) => {
    state.user = session?.user ?? null;
    if (state.user) showApp();
    else showAuth();
  });
}

function showAuth() {
  dom.authScreen.classList.remove('hidden');
  dom.appScreen.classList.add('hidden');
}

function showApp() {
  dom.authScreen.classList.add('hidden');
  dom.appScreen.classList.remove('hidden');
  const email = state.user.email;
  dom.userEmail.textContent = email;
  dom.userAvatar.textContent = email[0].toUpperCase();
  loadLibrary();
  setView('library');
}

// ─── Auth Tab Toggle ──────────────────────────────────────────
function bindAuthTabs() {
  dom.loginTab.addEventListener('click', () => {
    dom.loginTab.classList.add('active');
    dom.registerTab.classList.remove('active');
    dom.loginForm.classList.remove('hidden');
    dom.registerForm.classList.add('hidden');
    dom.loginError.classList.remove('show');
  });
  dom.registerTab.addEventListener('click', () => {
    dom.registerTab.classList.add('active');
    dom.loginTab.classList.remove('active');
    dom.registerForm.classList.remove('hidden');
    dom.loginForm.classList.add('hidden');
    dom.registerError.classList.remove('show');
  });
}

// ─── Login ────────────────────────────────────────────────────
function bindLoginForm() {
  dom.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = dom.loginEmail.value.trim();
    const password = dom.loginPassword.value;
    if (!email || !password) return;

    setLoading(dom.loginBtn, true);
    dom.loginError.classList.remove('show');

    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      dom.loginError.textContent = friendlyAuthError(error.message);
      dom.loginError.classList.add('show');
    }
    setLoading(dom.loginBtn, false);
  });
}

// ─── Register ─────────────────────────────────────────────────
function bindRegisterForm() {
  dom.registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = dom.registerEmail.value.trim();
    const password = dom.registerPassword.value;
    const password2 = dom.registerPassword2.value;

    dom.registerError.classList.remove('show');

    if (password !== password2) {
      dom.registerError.textContent = 'Passwords do not match.';
      dom.registerError.classList.add('show');
      return;
    }
    if (password.length < 6) {
      dom.registerError.textContent = 'Password must be at least 6 characters.';
      dom.registerError.classList.add('show');
      return;
    }

    setLoading(dom.registerBtn, true);
    const { error } = await sb.auth.signUp({ email, password });
    if (error) {
      dom.registerError.textContent = friendlyAuthError(error.message);
      dom.registerError.classList.add('show');
    } else {
      showToast('Check your email to confirm your account!', 'success');
      dom.loginTab.click();
      dom.loginEmail.value = email;
    }
    setLoading(dom.registerBtn, false);
  });
}

function friendlyAuthError(msg) {
  if (msg.includes('Invalid login')) return 'Invalid email or password.';
  if (msg.includes('already registered')) return 'An account with this email already exists.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before logging in.';
  return msg;
}

// ─── Logout ──────────────────────────────────────────────────
async function logout() {
  audio.pause();
  state.isPlaying = false;
  state.songs = [];
  state.filteredSongs = [];
  state.currentIndex = -1;
  updatePlayerUI();
  await sb.auth.signOut();
}

// ─── Library ─────────────────────────────────────────────────
async function loadLibrary() {
  showLoadingSkeleton();

  const { data, error } = await sb
    .from('songs')
    .select('*')
    .eq('user_id', state.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    showToast('Failed to load library.', 'error');
    dom.songsContainer.innerHTML = emptyStateHTML(
      'Failed to load', 'Something went wrong loading your library. Try refreshing.');
    return;
  }

  state.songs = data || [];
  applyFilterSort();
}

function applyFilterSort() {
  let songs = [...state.songs];

  // Filter
  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    songs = songs.filter(s =>
      s.title.toLowerCase().includes(q) ||
      (s.artist && s.artist.toLowerCase().includes(q)) ||
      (s.album && s.album.toLowerCase().includes(q))
    );
  }

  // Sort
  switch (state.sortBy) {
    case 'date_desc': songs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); break;
    case 'date_asc':  songs.sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); break;
    case 'title_asc': songs.sort((a, b) => a.title.localeCompare(b.title)); break;
    case 'title_desc':songs.sort((a, b) => b.title.localeCompare(a.title)); break;
    case 'artist':    songs.sort((a, b) => (a.artist||'').localeCompare(b.artist||'')); break;
  }

  state.filteredSongs = songs;
  updateSongCount();
  renderSongs();
}

function updateSongCount() {
  const total = state.songs.length;
  const filtered = state.filteredSongs.length;
  dom.songCount.textContent = state.searchQuery
    ? `${filtered} of ${total} songs`
    : `${total} song${total !== 1 ? 's' : ''}`;
}

function renderSongs() {
  if (state.filteredSongs.length === 0) {
    if (state.songs.length === 0) {
      dom.songsContainer.innerHTML = emptyStateHTML(
        'Your library is empty',
        'Upload your first song to get started.',
        true
      );
    } else {
      dom.songsContainer.innerHTML = emptyStateHTML(
        'No results',
        `No songs match "${state.searchQuery}".`
      );
    }
    return;
  }

  if (state.viewMode === 'grid') {
    dom.songsContainer.innerHTML = `<div class="songs-grid">${
      state.filteredSongs.map((s, i) => songCardHTML(s, i)).join('')
    }</div>`;
  } else {
    dom.songsContainer.innerHTML = `<div class="songs-list">${
      state.filteredSongs.map((s, i) => songRowHTML(s, i)).join('')
    }</div>`;
  }

  // Bind click events
  dom.songsContainer.querySelectorAll('[data-play-idx]').forEach(el => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('.song-action-btn, .song-row-del')) return;
      const idx = parseInt(el.dataset.playIdx);
      playSongAtIndex(idx);
    });
  });

  dom.songsContainer.querySelectorAll('[data-delete-id]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openDeleteModal(el.dataset.deleteId, el.dataset.deleteName);
    });
  });
}

function songCardHTML(song, idx) {
  const isPlaying = state.filteredSongs[state.currentIndex]?.id === song.id && state.isPlaying;
  const dur = song.duration ? formatTime(song.duration) : '';
  const coverHTML = song.cover_url
    ? `<img src="${escHtml(song.cover_url)}" alt="cover" loading="lazy" onerror="this.style.display='none'">`
    : `<div class="song-card-cover-placeholder">${iconMusic()}</div>`;

  return `
    <div class="song-card${isPlaying ? ' playing' : ''}" data-play-idx="${idx}">
      <div class="song-card-cover">
        ${coverHTML}
        <div class="song-card-play-overlay">
          <button class="song-play-btn">
            ${isPlaying ? iconPause(true) : iconPlay(true)}
          </button>
        </div>
      </div>
      <div class="song-card-info">
        <div class="song-card-title">${escHtml(song.title)}</div>
        <div class="song-card-artist">${escHtml(song.artist || 'Unknown Artist')}</div>
        <div class="song-card-meta">
          <span class="song-card-dur">${dur}</span>
          <div class="song-card-actions">
            <button class="song-action-btn" data-delete-id="${song.id}" data-delete-name="${escHtml(song.title)}" title="Delete">
              ${iconTrash()}
            </button>
          </div>
        </div>
      </div>
    </div>`;
}

function songRowHTML(song, idx) {
  const isPlaying = state.filteredSongs[state.currentIndex]?.id === song.id;
  const dur = song.duration ? formatTime(song.duration) : '—';
  const coverHTML = song.cover_url
    ? `<img src="${escHtml(song.cover_url)}" alt="cover" loading="lazy" onerror="this.style.display='none';this.parentElement.innerHTML='${iconMusic()}';">`
    : iconMusic();

  return `
    <div class="song-row${isPlaying ? ' playing' : ''}" data-play-idx="${idx}">
      <div class="song-row-num">
        ${isPlaying
          ? `<div class="playing-bars"><span></span><span></span><span></span></div>`
          : idx + 1
        }
      </div>
      <div class="song-row-cover">${coverHTML}</div>
      <div class="song-row-info">
        <div class="song-row-title">${escHtml(song.title)}</div>
        <div class="song-row-artist">${escHtml(song.artist || 'Unknown Artist')}</div>
      </div>
      <div class="song-row-dur">${dur}</div>
      <button class="song-row-del" data-delete-id="${song.id}" data-delete-name="${escHtml(song.title)}" title="Delete">
        ${iconTrash()}
      </button>
    </div>`;
}

function emptyStateHTML(title, subtitle, showUploadBtn = false) {
  return `
    <div class="empty-state">
      <div class="empty-icon">${iconMusic()}</div>
      <div class="empty-title">${title}</div>
      <p class="empty-subtitle">${subtitle}</p>
      ${showUploadBtn ? `<button class="btn-ghost" onclick="setView('upload')">Upload songs</button>` : ''}
    </div>`;
}

function showLoadingSkeleton() {
  const cards = Array(8).fill(0).map(() => `
    <div class="skeleton-card">
      <div class="skeleton-cover"></div>
      <div class="skeleton-info">
        <div class="skeleton-line"></div>
        <div class="skeleton-line short"></div>
      </div>
    </div>`).join('');
  dom.songsContainer.innerHTML = `<div class="skeleton-grid">${cards}</div>`;
}

// ─── Playback ─────────────────────────────────────────────────
async function playSongAtIndex(idx) {
  if (idx < 0 || idx >= state.filteredSongs.length) return;

  // Toggle play/pause on same song
  if (idx === state.currentIndex && audio.src) {
    togglePlayPause();
    return;
  }

  state.currentIndex = idx;
  const song = state.filteredSongs[idx];

  // Get signed URL for the audio file
  const { data, error } = await sb.storage
    .from('audio')
    .createSignedUrl(song.file_path, 3600);

  if (error || !data) {
    showToast('Could not load song. Try again.', 'error');
    return;
  }

  audio.src = data.signedUrl;
  audio.play().then(() => {
    state.isPlaying = true;
    updatePlayerUI();
    updatePlayingStateInList();
  }).catch(err => {
    console.error('Playback failed:', err);
    showToast('Playback failed.', 'error');
  });

  // Update player bar info
  dom.playerSongTitle.textContent = song.title;
  dom.playerSongArtist.textContent = song.artist || 'Unknown Artist';

  if (song.cover_url) {
    dom.playerCoverImg.innerHTML = `<img src="${escHtml(song.cover_url)}" alt="cover" onerror="this.style.display='none'">`;
  } else {
    dom.playerCoverImg.innerHTML = iconMusic();
  }
}

function togglePlayPause() {
  if (!audio.src) return;
  if (state.isPlaying) {
    audio.pause();
    state.isPlaying = false;
  } else {
    audio.play();
    state.isPlaying = true;
  }
  updatePlayerUI();
}

function playNext() {
  const len = state.filteredSongs.length;
  if (len === 0) return;

  let nextIdx;
  if (state.isShuffle) {
    nextIdx = Math.floor(Math.random() * len);
  } else {
    nextIdx = (state.currentIndex + 1) % len;
  }
  playSongAtIndex(nextIdx);
}

function playPrev() {
  const len = state.filteredSongs.length;
  if (len === 0) return;

  // If > 3s in, restart current song
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }

  let prevIdx;
  if (state.isShuffle) {
    prevIdx = Math.floor(Math.random() * len);
  } else {
    prevIdx = (state.currentIndex - 1 + len) % len;
  }
  playSongAtIndex(prevIdx);
}

function playAll() {
  if (state.filteredSongs.length === 0) return;
  state.isShuffle = false;
  updateShuffleUI();
  playSongAtIndex(0);
}

function shuffleAll() {
  if (state.filteredSongs.length === 0) return;
  state.isShuffle = true;
  updateShuffleUI();
  const idx = Math.floor(Math.random() * state.filteredSongs.length);
  playSongAtIndex(idx);
}

// ─── Audio Events ─────────────────────────────────────────────
audio.addEventListener('timeupdate', () => {
  if (!audio.duration) return;
  const pct = (audio.currentTime / audio.duration) * 100;
  dom.progressFill.style.width = pct + '%';
  dom.timeCurrent.textContent = formatTime(audio.currentTime);
});

audio.addEventListener('loadedmetadata', () => {
  dom.timeTotal.textContent = formatTime(audio.duration);
  // Save duration to DB if not set
  const song = state.filteredSongs[state.currentIndex];
  if (song && !song.duration) {
    sb.from('songs').update({ duration: Math.round(audio.duration) }).eq('id', song.id);
    song.duration = Math.round(audio.duration);
  }
});

audio.addEventListener('ended', () => {
  if (state.repeatMode === 'one') {
    audio.currentTime = 0;
    audio.play();
  } else if (state.repeatMode === 'all') {
    playNext();
  } else if (state.currentIndex < state.filteredSongs.length - 1) {
    playNext();
  } else {
    state.isPlaying = false;
    updatePlayerUI();
  }
});

audio.addEventListener('play', () => {
  state.isPlaying = true;
  updatePlayerUI();
  updatePlayingStateInList();
});

audio.addEventListener('pause', () => {
  state.isPlaying = false;
  updatePlayerUI();
  updatePlayingStateInList();
});

audio.addEventListener('error', () => {
  showToast('Error playing this song.', 'error');
  state.isPlaying = false;
  updatePlayerUI();
});

// ─── Player UI ────────────────────────────────────────────────
function updatePlayerUI() {
  // Play/pause icon
  dom.playIcon.style.display = state.isPlaying ? 'none' : 'block';
  dom.pauseIcon.style.display = state.isPlaying ? 'block' : 'none';
}

function updateShuffleUI() {
  dom.btnShuffle.classList.toggle('active', state.isShuffle);
}

function updatePlayingStateInList() {
  // Update playing highlights in rendered list
  renderSongs();
}

// Progress bar click
dom.progressTrack && dom.progressTrack.addEventListener('click', (e) => {
  if (!audio.duration) return;
  const rect = dom.progressTrack.getBoundingClientRect();
  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  audio.currentTime = pct * audio.duration;
});

// Drag on progress bar
let isDragging = false;
dom.progressTrack && dom.progressTrack.addEventListener('mousedown', () => isDragging = true);
document.addEventListener('mousemove', (e) => {
  if (!isDragging || !audio.duration) return;
  const rect = dom.progressTrack.getBoundingClientRect();
  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  audio.currentTime = pct * audio.duration;
});
document.addEventListener('mouseup', () => isDragging = false);

// Volume
function bindVolumeControl() {
  if (!dom.volumeTrack) return;
  const setVolume = (e) => {
    const rect = dom.volumeTrack.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    state.volume = pct;
    audio.volume = pct;
    dom.volumeFill.style.width = (pct * 100) + '%';
  };
  let volDragging = false;
  dom.volumeTrack.addEventListener('click', setVolume);
  dom.volumeTrack.addEventListener('mousedown', () => volDragging = true);
  document.addEventListener('mousemove', (e) => { if (volDragging) setVolume(e); });
  document.addEventListener('mouseup', () => volDragging = false);
  dom.volumeFill.style.width = (state.volume * 100) + '%';
}

// ─── Keyboard Shortcuts ───────────────────────────────────────
document.addEventListener('keydown', (e) => {
  // Don't fire if typing in an input
  if (e.target.matches('input, textarea')) return;

  switch (e.code) {
    case 'Space':
      e.preventDefault();
      togglePlayPause();
      break;
    case 'ArrowRight':
      if (e.altKey) { e.preventDefault(); playNext(); }
      else if (audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      break;
    case 'ArrowLeft':
      if (e.altKey) { e.preventDefault(); playPrev(); }
      else if (audio.duration) audio.currentTime = Math.max(0, audio.currentTime - 5);
      break;
    case 'ArrowUp':
      e.preventDefault();
      state.volume = Math.min(1, state.volume + 0.05);
      audio.volume = state.volume;
      if (dom.volumeFill) dom.volumeFill.style.width = (state.volume * 100) + '%';
      break;
    case 'ArrowDown':
      e.preventDefault();
      state.volume = Math.max(0, state.volume - 0.05);
      audio.volume = state.volume;
      if (dom.volumeFill) dom.volumeFill.style.width = (state.volume * 100) + '%';
      break;
  }
});

// ─── Upload ───────────────────────────────────────────────────
function bindUploadZone() {
  const zone = dom.uploadZone;
  const input = dom.audioFileInput;

  // Drag & drop
  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('drag-over');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) handleAudioFileSelect(file);
  });

  input.addEventListener('change', () => {
    if (input.files[0]) handleAudioFileSelect(input.files[0]);
  });

  dom.removeFileBtn.addEventListener('click', clearAudioFile);

  dom.coverFileInput.addEventListener('change', () => {
    const file = dom.coverFileInput.files[0];
    if (!file) return;
    state.coverFile = file;
    const url = URL.createObjectURL(file);
    dom.coverPreview.innerHTML = `<img src="${url}" style="width:100%;height:100%;object-fit:cover;border-radius:7px;" alt="cover">`;
    dom.coverPreview.innerHTML += `<input type="file" id="cover-file-input" accept="image/*" style="position:absolute;inset:0;opacity:0;cursor:pointer;">`;
    // Re-bind after inner HTML change
    document.getElementById('cover-file-input').addEventListener('change', () => {
      const f = document.getElementById('cover-file-input').files[0];
      if (f) { state.coverFile = f; const u = URL.createObjectURL(f); dom.coverImg.src = u; }
    });
  });

  dom.uploadBtn.addEventListener('click', handleUpload);
}

function handleAudioFileSelect(file) {
  const allowed = ['audio/mpeg','audio/mp3','audio/wav','audio/ogg','audio/flac','audio/aac','audio/m4a','audio/x-m4a'];
  const ext = file.name.split('.').pop().toLowerCase();
  const allowedExts = ['mp3','wav','ogg','flac','aac','m4a','opus'];

  if (!allowedExts.includes(ext)) {
    showToast('Unsupported file type. Use MP3, WAV, FLAC, AAC, OGG, or M4A.', 'error');
    return;
  }

  state.uploadFile = file;
  dom.selectedFileName.textContent = file.name;
  dom.selectedFileSize.textContent = formatFileSize(file.size);
  dom.selectedFile.classList.add('show');
  dom.uploadFields.classList.add('show');

  // Auto-fill title from filename
  const nameWithout = file.name.replace(/\.[^.]+$/, '');
  // Try "Artist - Title" pattern
  const match = nameWithout.match(/^(.+?)\s*[-–]\s*(.+)$/);
  if (match) {
    dom.songArtistInput.value = match[1].trim();
    dom.songTitleInput.value = match[2].trim();
  } else {
    dom.songTitleInput.value = nameWithout;
  }
}

function clearAudioFile() {
  state.uploadFile = null;
  state.coverFile = null;
  dom.audioFileInput.value = '';
  dom.selectedFile.classList.remove('show');
  dom.uploadFields.classList.remove('show');
  dom.uploadProgressWrap.classList.remove('show');
  dom.songTitleInput.value = '';
  dom.songArtistInput.value = '';
  dom.coverPreview.innerHTML = iconCoverPlaceholder() + `<input type="file" id="cover-file-input" accept="image/*" style="position:absolute;inset:0;opacity:0;cursor:pointer;">`;
  dom.coverFileInput && bindCoverInput();
}

function bindCoverInput() {
  const inp = document.getElementById('cover-file-input');
  if (!inp) return;
  inp.addEventListener('change', () => {
    const file = inp.files[0];
    if (!file) return;
    state.coverFile = file;
    const url = URL.createObjectURL(file);
    dom.coverPreview.innerHTML = `<img src="${url}" style="width:100%;height:100%;object-fit:cover;border-radius:7px;" alt="cover"><input type="file" id="cover-file-input" accept="image/*" style="position:absolute;inset:0;opacity:0;cursor:pointer;">`;
    bindCoverInput();
  });
}

async function handleUpload() {
  if (!state.uploadFile) return showToast('Select an audio file first.', 'error');
  const title = dom.songTitleInput.value.trim();
  if (!title) {
    dom.songTitleInput.focus();
    showToast('Enter a song title.', 'error');
    return;
  }
  if (state.isUploading) return;

  state.isUploading = true;
  dom.uploadBtn.disabled = true;
  dom.uploadBtn.querySelector('.btn-text').textContent = 'Uploading…';
  dom.uploadProgressWrap.classList.add('show');

  const uid = state.user.id;
  const ext = state.uploadFile.name.split('.').pop().toLowerCase();
  const audioPath = `${uid}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;

  try {
    // Upload audio
    setProgress(10);
    const { error: audioErr } = await sb.storage
      .from('audio')
      .upload(audioPath, state.uploadFile, { upsert: false });

    if (audioErr) throw new Error(audioErr.message);
    setProgress(60);

    // Upload cover (if any)
    let coverUrl = null;
    if (state.coverFile) {
      const coverExt = state.coverFile.name.split('.').pop().toLowerCase();
      const coverPath = `${uid}/${Date.now()}_cover.${coverExt}`;
      const { error: coverErr } = await sb.storage
        .from('covers')
        .upload(coverPath, state.coverFile, { upsert: false });

      if (!coverErr) {
        const { data: pubData } = sb.storage.from('covers').getPublicUrl(coverPath);
        coverUrl = pubData?.publicUrl || null;
      }
    }
    setProgress(80);

    // Insert metadata
    const artist = dom.songArtistInput.value.trim() || null;
    const { error: dbErr } = await sb.from('songs').insert({
      user_id: uid,
      title,
      artist,
      file_path: audioPath,
      cover_url: coverUrl,
    });

    if (dbErr) {
      // Clean up uploaded file
      await sb.storage.from('audio').remove([audioPath]);
      throw new Error(dbErr.message);
    }

    setProgress(100);
    showToast(`"${title}" uploaded successfully!`, 'success');

    setTimeout(() => {
      clearAudioFile();
      state.isUploading = false;
      dom.uploadBtn.disabled = false;
      dom.uploadBtn.querySelector('.btn-text').textContent = 'Upload Song';
      dom.uploadProgressWrap.classList.remove('show');
      setProgress(0);
      loadLibrary();
      setView('library');
    }, 600);

  } catch (err) {
    console.error(err);
    showToast('Upload failed: ' + err.message, 'error');
    state.isUploading = false;
    dom.uploadBtn.disabled = false;
    dom.uploadBtn.querySelector('.btn-text').textContent = 'Upload Song';
    setProgress(0);
  }
}

function setProgress(pct) {
  dom.progressBarFill.style.width = pct + '%';
  dom.progressPct.textContent = pct + '%';
}

// ─── Delete ───────────────────────────────────────────────────
function openDeleteModal(id, name) {
  state.pendingDeleteId = id;
  dom.modalSongName.textContent = name;
  dom.deleteModal.classList.remove('hidden');
}

function closeDeleteModal() {
  state.pendingDeleteId = null;
  dom.deleteModal.classList.add('hidden');
}

async function confirmDelete() {
  const id = state.pendingDeleteId;
  if (!id) return;

  const song = state.songs.find(s => s.id === id);
  closeDeleteModal();

  // If currently playing this song, stop
  const playingSong = state.filteredSongs[state.currentIndex];
  if (playingSong?.id === id) {
    audio.pause();
    audio.src = '';
    state.isPlaying = false;
    state.currentIndex = -1;
    dom.playerSongTitle.textContent = 'No song playing';
    dom.playerSongArtist.textContent = '';
    dom.playerCoverImg.innerHTML = iconMusic();
    updatePlayerUI();
  }

  // Delete from storage
  if (song?.file_path) {
    await sb.storage.from('audio').remove([song.file_path]);
  }
  if (song?.cover_url) {
    // Extract path from URL
    const match = song.cover_url.match(/covers\/(.+)$/);
    if (match) await sb.storage.from('covers').remove([match[1]]);
  }

  // Delete from DB
  const { error } = await sb.from('songs').delete().eq('id', id);
  if (error) {
    showToast('Delete failed.', 'error');
    return;
  }

  state.songs = state.songs.filter(s => s.id !== id);
  applyFilterSort();
  showToast('Song deleted.', 'info');
}

// ─── View Management ──────────────────────────────────────────
function setView(view) {
  state.currentView = view;

  // Hide all views
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  // Show selected
  const viewEl = document.getElementById(view + '-view');
  if (viewEl) viewEl.classList.add('active');

  // Update nav highlights
  ['library','upload'].forEach(v => {
    dom['nav' + v.charAt(0).toUpperCase() + v.slice(1)]?.classList.toggle('active', v === view);
    dom['mobileNav' + v.charAt(0).toUpperCase() + v.slice(1)]?.classList.toggle('active', v === view);
  });
}

// ─── Bind All Events ─────────────────────────────────────────
function bindEvents() {
  bindAuthTabs();
  bindLoginForm();
  bindRegisterForm();

  // Nav
  dom.navLibrary?.addEventListener('click', () => setView('library'));
  dom.navUpload?.addEventListener('click', () => setView('upload'));
  dom.mobileNavLibrary?.addEventListener('click', () => setView('library'));
  dom.mobileNavUpload?.addEventListener('click', () => setView('upload'));

  // Logout
  dom.btnLogout?.addEventListener('click', logout);
  dom.mobileNavLogout?.addEventListener('click', logout);

  // Player controls
  dom.btnPlayPause?.addEventListener('click', togglePlayPause);
  dom.btnNext?.addEventListener('click', playNext);
  dom.btnPrev?.addEventListener('click', playPrev);
  dom.btnShuffle?.addEventListener('click', () => {
    state.isShuffle = !state.isShuffle;
    updateShuffleUI();
  });
  dom.btnRepeat?.addEventListener('click', () => {
    const modes = ['none','all','one'];
    const nextIdx = (modes.indexOf(state.repeatMode) + 1) % modes.length;
    state.repeatMode = modes[nextIdx];
    dom.btnRepeat.classList.toggle('active', state.repeatMode !== 'none');
    dom.btnRepeat.title = state.repeatMode === 'one' ? 'Repeat: One' : state.repeatMode === 'all' ? 'Repeat: All' : 'Repeat: Off';
    // Show "1" indicator for repeat-one
    const svg = dom.btnRepeat.querySelector('svg');
    if (svg) svg.style.filter = state.repeatMode === 'one' ? 'drop-shadow(0 0 4px currentColor)' : 'none';
  });

  // Library controls
  dom.searchInput?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    applyFilterSort();
  });
  dom.sortSelect?.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    applyFilterSort();
  });
  dom.viewGridBtn?.addEventListener('click', () => {
    state.viewMode = 'grid';
    dom.viewGridBtn.classList.add('active');
    dom.viewListBtn.classList.remove('active');
    renderSongs();
  });
  dom.viewListBtn?.addEventListener('click', () => {
    state.viewMode = 'list';
    dom.viewListBtn.classList.add('active');
    dom.viewGridBtn.classList.remove('active');
    renderSongs();
  });

  dom.playAllBtn?.addEventListener('click', playAll);
  dom.shuffleAllBtn?.addEventListener('click', shuffleAll);

  // Upload
  bindUploadZone();
  bindVolumeControl();
  bindCoverInput();

  // Delete modal
  dom.confirmDeleteBtn?.addEventListener('click', confirmDelete);
  dom.cancelDeleteBtn?.addEventListener('click', closeDeleteModal);
  dom.deleteModal?.addEventListener('click', (e) => {
    if (e.target === dom.deleteModal) closeDeleteModal();
  });
}

// ─── Toast ───────────────────────────────────────────────────
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<div class="toast-dot"></div><span>${escHtml(message)}</span>`;
  dom.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity 0.3s, transform 0.3s';
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ─── Helpers ─────────────────────────────────────────────────
function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setLoading(btn, loading) {
  if (loading) btn.classList.add('loading');
  else btn.classList.remove('loading');
  btn.disabled = loading;
}

// ─── Icons ───────────────────────────────────────────────────
function iconMusic() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
  </svg>`;
}
function iconPlay(fill = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill ? 'white' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="5 3 19 12 5 21 5 3"/>
  </svg>`;
}
function iconPause(fill = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill ? 'white' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
  </svg>`;
}
function iconTrash() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
  </svg>`;
}
function iconCoverPlaceholder() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="width:22px;height:22px;color:var(--text-muted);opacity:0.5;">
    <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
  </svg>`;
}
