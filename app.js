(() => {
  const TOTAL = 90;
  const numbers = Array.from({ length: TOTAL }, (_, i) => i + 1);
  let remaining = [...numbers];
  let drawn = [];

  const board = document.getElementById('board');
  const current = document.getElementById('current-number');
  const lastNumberLabel = document.getElementById('last-number-label');
  const remainingLabel = document.getElementById('remaining');
  const drawnLabel = document.getElementById('drawn-count');
  const drawBtn = document.getElementById('draw-btn');
  const resetBtn = document.getElementById('reset-btn');
  const resetConfirmDialog = document.getElementById('reset-confirm-dialog');
  const resetConfirmBtn = document.getElementById('reset-confirm-btn');
  const resetCancelBtn = document.getElementById('reset-cancel-btn');
  const fullscreenBtn = document.getElementById('fullscreen-btn');
  const menuToggle = document.getElementById('menu-toggle');
  const topMenu = document.getElementById('top-menu');
  const themeAutoInput = document.getElementById('theme-opt-auto');
  const themeDarkInput = document.getElementById('theme-opt-dark');
  const themeLightInput = document.getElementById('theme-opt-light');
  const modeAutoInput = document.getElementById('mode-opt-auto');
  const modeWebcamInput = document.getElementById('mode-opt-webcam');
  const randomPanel = document.getElementById('random-panel');
  const cameraPanel = document.getElementById('camera-panel');
  const camPreview = document.getElementById('cam-preview');
  const camFrame = document.querySelector('.cam-frame');
  const ocrTargetBox = document.getElementById('ocr-target-box');
  const camCapture = document.getElementById('cam-capture');
  const startCamBtn = document.getElementById('start-cam-btn');
  const stopCamBtn = document.getElementById('stop-cam-btn');
  const camSelect = document.getElementById('cam-select');
  const camZoomInput = document.getElementById('cam-zoom');
  const camZoomValue = document.getElementById('cam-zoom-value');
  const ocrReadBtn = document.getElementById('ocr-read-btn');
  const ocrStatus = document.getElementById('ocr-status');
  const ocrConfirmBtn = document.getElementById('ocr-confirm-btn');
  const ocrAutoMark = document.getElementById('ocr-auto-mark');
  const ticketTrackerStatus = document.getElementById('ticket-tracker-status');
  const importTicketSetBtn = document.getElementById('import-ticket-set');
  const clearTicketSetBtn = document.getElementById('clear-ticket-set');
  const showWinningTicketsBtn = document.getElementById('show-winning-tickets');
  const winningTicketsPanel = document.getElementById('winning-tickets-panel');
  const winningTicketList = document.getElementById('winning-ticket-list');
  const winningTicketEmpty = document.getElementById('winning-ticket-empty');
  const ticketSetFileInput = document.getElementById('ticket-set-file');
  const ticketImportStatus = document.getElementById('ticket-import-status');

  const cells = new Map();
  let cameraStream = null;
  let pendingDetectedNumber = null;
  let readingOcr = false;
  let drawingInProgress = false;
  let activeDrawToken = 0;
  let drawAnimationTimeout = null;
  let drawAnimationResolve = null;
  let drawAnimationRunId = 0;
  let resetDialogLastFocus = null;
  let currentMode = 'random';
  let ocrWorker = null;
  let ocrWorkerPromise = null;
  let ticketCatalog = null;
  let numberToTicketIndexes = new Map();
  let ticketHits = [];
  let winningTicketIndexes = new Set();
  let winningOrder = [];

  const THEME_KEY = 'quina-theme';
  const MODE_KEY = 'quina-play-mode';
  const DRAWN_KEY = 'quina-drawn-numbers';
  const TICKETS_CATALOG_KEY = 'quina-ticket-catalog-v1';
  const CAMERA_DEVICE_KEY = 'quina-camera-device-id';
  const CAMERA_ZOOM_KEY = 'quina-camera-zoom';
  const OCR_ENABLED = false;
  const DEFAULT_DRAW_ANIMATION_MS = 2200;
  const OCR_AUTO_MARK_MIN_CONFIDENCE = 72;
  const OCR_EARLY_EXIT_CONFIDENCE = 85;
  const OCR_ROI_SIZE = 320;
  const OCR_INNER_PADDING = 24;
  let cameraZoom = 1;

  if (board) {
    numbers.forEach((num) => {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.textContent = String(num);
      cell.dataset.number = String(num);
      board.appendChild(cell);
      cells.set(num, cell);
    });
  }

  // Events principals
  drawBtn?.addEventListener('click', drawNumber);
  resetBtn?.addEventListener('click', requestResetGame);
  resetConfirmBtn?.addEventListener('click', () => {
    closeResetDialog();
    resetGame();
  });
  resetCancelBtn?.addEventListener('click', () => {
    closeResetDialog({ restoreFocus: true });
  });
  resetConfirmDialog?.addEventListener('click', (event) => {
    if (event.target === resetConfirmDialog) {
      closeResetDialog({ restoreFocus: true });
    }
  });
  fullscreenBtn?.addEventListener('click', toggleFullscreen);
  menuToggle?.addEventListener('click', toggleTopMenu);
  [themeAutoInput, themeDarkInput, themeLightInput].forEach((input) => {
    input?.addEventListener('change', () => {
      if (input.checked) onThemeToggleClick(input.value);
    });
  });
  [modeAutoInput, modeWebcamInput].forEach((input) => {
    input?.addEventListener('change', () => {
      if (input.checked) setMode(input.value);
    });
  });
  startCamBtn?.addEventListener('click', startCamera);
  stopCamBtn?.addEventListener('click', stopCamera);
  camSelect?.addEventListener('change', onCameraSelectionChange);
  camZoomInput?.addEventListener('input', () => {
    setCameraZoom(camZoomInput.value);
  });
  ocrReadBtn?.addEventListener('click', detectNumberFromCamera);
  ocrConfirmBtn?.addEventListener('click', confirmSuggestedNumber);
  navigator.mediaDevices?.addEventListener?.('devicechange', () => {
    void refreshCameraDevices();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (resetConfirmDialog && !resetConfirmDialog.hidden) {
        closeResetDialog({ restoreFocus: true });
        return;
      }
      if (topMenu && !topMenu.hidden) {
        closeTopMenu({ restoreFocus: true });
      }
      return;
    }

    if (!shouldHandleDrawShortcut(event)) {
      return;
    }

    if (event.code === 'Space' || event.key === ' ') {
      event.preventDefault();
      if (currentMode === 'camera') {
        if (!cameraStream) {
          setOcrStatus('Activa la càmera abans de llegir un número.', 'warn');
          return;
        }
        detectNumberFromCamera();
      } else {
        drawNumber();
      }
    }
  });

  document.addEventListener('click', (event) => {
    if (!topMenu || topMenu.hidden) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (!topMenu.contains(target) && !menuToggle?.contains(target)) {
      closeTopMenu();
    }
  });

  window.addEventListener('beforeunload', () => {
    stopCamera();
    void terminateOcrWorker();
  });
  document.addEventListener('fullscreenchange', updateFullscreenButtonLabel);

  initTheme();
  registerServiceWorker();
  initCameraZoom();
  initOcrAvailability();
  initMode();
  initTicketTracking();
  initTicketImportControls();
  initGameState();
  updateFullscreenButtonLabel();

  function getDrawAnimationDurationMs() {
    const custom = window.__quinaTestConfig?.drawAnimationMs;
    return Number.isFinite(custom) && custom >= 0 ? custom : DEFAULT_DRAW_ANIMATION_MS;
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Ignora errors de SW (p. ex. en entorns de prova)
      });
    });
  }

  // Extreu un número aleatori i actualitza estat/UI
  async function drawNumber() {
    if (drawingInProgress || currentMode !== 'random') return;
    if (remaining.length === 0) {
      if (drawBtn) {
        drawBtn.disabled = true;
        setDrawButtonLabel('Tots els números trets');
      }
      if (current) current.textContent = 'Fi';
      return;
    }

    drawingInProgress = true;
    const myDrawToken = ++activeDrawToken;
    if (drawBtn) drawBtn.disabled = true;

    const completed = await playDrawAnimation(getDrawAnimationDurationMs());
    if (myDrawToken !== activeDrawToken) {
      return;
    }
    if (!completed || currentMode !== 'random') {
      drawingInProgress = false;
      if (drawBtn && remaining.length > 0 && currentMode === 'random') {
        drawBtn.disabled = false;
      }
      return;
    }

    if (remaining.length === 0) {
      drawingInProgress = false;
      return;
    }

    const idx = Math.floor(Math.random() * remaining.length);
    const num = remaining[idx];
    markDrawnNumber(num);
    if (myDrawToken === activeDrawToken) {
      drawingInProgress = false;
      if (drawBtn && remaining.length > 0 && currentMode === 'random') {
        drawBtn.disabled = false;
      }
    }
  }

  function markDrawnNumber(num, { animate = true, persist = true, track = true } = {}) {
    const numeric = Number(num);
    if (!Number.isInteger(numeric) || numeric < 1 || numeric > TOTAL) {
      return false;
    }

    const idx = remaining.indexOf(numeric);
    if (idx === -1) {
      return false;
    }

    remaining.splice(idx, 1);
    drawn.push(numeric);

    if (current) {
      current.classList.remove('is-final');
      current.textContent = String(numeric);
      if (animate) {
        void current.offsetWidth;
        current.classList.add('is-final');
        window.setTimeout(() => {
          current.classList.remove('is-final');
        }, 450);
      }
    }

    const cell = cells.get(numeric);
    if (cell) {
      cell.classList.add('drawn');
    }

    if (persist) {
      persistDrawnNumbers();
    }

    if (track) {
      trackDrawnNumber(numeric);
    }

    updateStats();

    if (remaining.length === 0 && drawBtn) {
      drawBtn.disabled = true;
      setDrawButtonLabel('Tots els números trets');
    }

    return true;
  }

  function persistDrawnNumbers() {
    setStoredValue(DRAWN_KEY, JSON.stringify(drawn));
  }

  function initGameState() {
    const raw = getStoredValue(DRAWN_KEY);
    remaining = [...numbers];
    drawn = [];
    cells.forEach((cell) => cell.classList.remove('drawn'));

    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const seen = new Set();
          parsed.forEach((val) => {
            const numeric = Number(val);
            if (Number.isInteger(numeric) && numeric >= 1 && numeric <= TOTAL && !seen.has(numeric)) {
              seen.add(numeric);
              markDrawnNumber(numeric, { animate: false, persist: false, track: false });
            }
          });
        }
      } catch (err) {
        // Ignora dades corruptes a localStorage
      }
    }

    recomputeTicketTrackingFromDrawn();

    if (drawn.length === 0) {
      if (current) current.textContent = '--';
      if (drawBtn) {
        drawBtn.disabled = false;
        setDrawButtonLabel('Treure número aleatori');
      }
    }
    updateStats();
  }

  // Reinicia la partida
  function requestResetGame() {
    openResetDialog();
  }

  function openResetDialog() {
    if (!resetConfirmDialog) {
      resetGame();
      return;
    }
    closeTopMenu();
    resetDialogLastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    resetConfirmDialog.hidden = false;
    resetConfirmBtn?.focus();
  }

  function closeResetDialog({ restoreFocus = false } = {}) {
    if (!resetConfirmDialog) return;
    resetConfirmDialog.hidden = true;
    if (restoreFocus && resetDialogLastFocus) {
      resetDialogLastFocus.focus();
    }
    resetDialogLastFocus = null;
  }

  async function toggleFullscreen() {
    if (!document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
      } catch (err) {
        // Ignora errors (p. ex. bloqueig del navegador)
      }
    } else {
      try {
        await document.exitFullscreen();
      } catch (err) {
        // Ignora errors en sortir de pantalla completa
      }
    }
    closeTopMenu();
    updateFullscreenButtonLabel();
  }

  function updateFullscreenButtonLabel() {
    if (!fullscreenBtn) return;
    const active = Boolean(document.fullscreenElement);
    document.body.classList.toggle('fullscreen-mode', active);
    const label = active ? 'Sortir de pantalla completa' : 'Activa pantalla completa';
    fullscreenBtn.setAttribute('aria-label', label);
    fullscreenBtn.setAttribute('title', label);
  }

  function resetGame() {
    closeTopMenu();
    stopDrawAnimation();
    remaining = [...numbers];
    drawn = [];
    setStoredValue(DRAWN_KEY, '[]');
    if (current) current.textContent = '--';
    if (drawBtn) {
      drawBtn.disabled = false;
      setDrawButtonLabel('Treure número aleatori');
    }
    pendingDetectedNumber = null;
    updateSuggestionButton();
    if (currentMode === 'camera') {
      setOcrStatus('Partida reiniciada. Torna a llegir el número del bombo.', 'info');
    } else {
      setOcrStatus('Mode aleatori actiu.', 'info');
    }

    cells.forEach((cell) => cell.classList.remove('drawn'));
    resetTicketTrackingProgress();
    updateStats();
  }

  function initOcrAvailability() {
    if (OCR_ENABLED) return;
    stopCamera();
    cameraPanel?.classList.add('hidden-panel');
    if (modeWebcamInput) {
      modeWebcamInput.disabled = true;
      modeWebcamInput.checked = false;
    }
  }

  function initTicketTracking() {
    ticketCatalog = loadTicketCatalog();
    buildTicketIndex();
    resetTicketTrackingProgress();
    renderTicketTracking();
  }

  function initTicketImportControls() {
    importTicketSetBtn?.addEventListener('click', () => {
      ticketSetFileInput?.click();
    });

    showWinningTicketsBtn?.addEventListener('click', () => {
      if (!winningTicketsPanel) return;
      const willOpen = winningTicketsPanel.hidden;
      winningTicketsPanel.hidden = !willOpen;
      showWinningTicketsBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (willOpen) {
        renderWinningTicketsList();
      }
    });

    clearTicketSetBtn?.addEventListener('click', () => {
      ticketCatalog = null;
      buildTicketIndex();
      resetTicketTrackingProgress();
      setStoredValue(TICKETS_CATALOG_KEY, '');
      setTicketImportStatus('Set de cartrons esborrat.', 'warn');
      renderWinningTicketsList();
    });

    ticketSetFileInput?.addEventListener('change', async (event) => {
      const input = event.target;
      const file = input?.files?.[0];
      if (!file) return;

      try {
        const content = await file.text();
        const parsed = JSON.parse(content);
        const ok = importTicketCatalog(parsed);
        if (!ok) {
          setTicketImportStatus('Fitxer invàlid: no té l\'estructura esperada de set de cartrons.', 'error');
          return;
        }
        setTicketImportStatus(`Set importat correctament (${ticketCatalog.ticketCount} cartrons).`, 'success');
        renderWinningTicketsList();
      } catch (err) {
        setTicketImportStatus('No s\'ha pogut importar el fitxer JSON.', 'error');
      } finally {
        input.value = '';
      }
    });
  }

  function loadTicketCatalog() {
    const raw = getStoredValue(TICKETS_CATALOG_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return normalizeTicketCatalog(parsed);
    } catch (err) {
      return null;
    }
  }

  function normalizeTicketCatalog(parsed) {
    if (!parsed || !Array.isArray(parsed.tickets)) return null;

    const seenFp = new Set();
    const tickets = [];

    parsed.tickets.forEach((t, idx) => {
      if (!t || !Array.isArray(t.numbers) || t.numbers.length !== 15) return;

      const nums = t.numbers
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= TOTAL)
        .sort((a, b) => a - b);

      if (nums.length !== 15) return;
      for (let i = 1; i < nums.length; i += 1) {
        if (nums[i] === nums[i - 1]) return;
      }

      const fp = nums.join(',');
      if (seenFp.has(fp)) return;
      seenFp.add(fp);
      const hash = /^Q[A-Z0-9]{7}$/.test(String(t.hash || '').toUpperCase())
        ? String(t.hash).toUpperCase()
        : ticketHashFromNumbers(nums);

      tickets.push({
        ticketId: typeof t.ticketId === 'string' && t.ticketId.trim() ? t.ticketId : `T-${idx + 1}`,
        fingerprint: fp,
        hash,
        numbers: nums,
      });
    });

    if (!tickets.length) return null;

    return {
      createdAt: parsed.createdAt || null,
      pageCount: Number(parsed.pageCount) || 0,
      ticketCount: tickets.length,
      tickets,
    };
  }

  function importTicketCatalog(parsed) {
    const normalized = normalizeTicketCatalog(parsed);
    if (!normalized) return false;

    ticketCatalog = normalized;
    setStoredValue(TICKETS_CATALOG_KEY, JSON.stringify(normalized));
    buildTicketIndex();
    recomputeTicketTrackingFromDrawn();
    return true;
  }

  function buildTicketIndex() {
    numberToTicketIndexes = new Map();
    if (!ticketCatalog?.tickets?.length) {
      ticketHits = [];
      return;
    }

    ticketHits = Array(ticketCatalog.tickets.length).fill(0);
    ticketCatalog.tickets.forEach((ticket, idx) => {
      ticket.numbers.forEach((num) => {
        const key = Number(num);
        if (!Number.isInteger(key)) return;
        if (!numberToTicketIndexes.has(key)) {
          numberToTicketIndexes.set(key, []);
        }
        numberToTicketIndexes.get(key).push(idx);
      });
    });
  }

  function resetTicketTrackingProgress() {
    winningTicketIndexes = new Set();
    winningOrder = [];
    if (ticketHits.length) {
      ticketHits.fill(0);
    }
    renderTicketTracking();
    renderWinningTicketsList();
  }

  function recomputeTicketTrackingFromDrawn() {
    resetTicketTrackingProgress();
    drawn.forEach((num) => trackDrawnNumber(num, { render: false }));
    renderTicketTracking();
  }

  function trackDrawnNumber(num, { render = true } = {}) {
    if (!ticketCatalog?.tickets?.length) return;
    const ticketIndexes = numberToTicketIndexes.get(num) || [];

    ticketIndexes.forEach((idx) => {
      if (winningTicketIndexes.has(idx)) return;
      ticketHits[idx] += 1;
      if (ticketHits[idx] === 15) {
        winningTicketIndexes.add(idx);
        winningOrder.push(idx);
      }
    });

    if (render) {
      renderTicketTracking();
      renderWinningTicketsList();
    }
  }

  function renderTicketTracking() {
    if (!ticketTrackerStatus) return;

    if (!ticketCatalog?.tickets?.length) {
      setTicketTrackerBadge('empty', 'Set de cartrons: no carregat.');
      return;
    }

    const completed = winningTicketIndexes.size;
    const total = ticketCatalog.ticketCount;
    setTicketTrackerBadge('loaded', `Set de cartrons carregat (${total}). Quines detectades: ${completed}/${total}.`);
  }

  function setTicketTrackerBadge(state, text) {
    if (!ticketTrackerStatus) return;
    ticketTrackerStatus.dataset.state = state;
    ticketTrackerStatus.title = 'Si carregues un set de cartrons, podràs comprovar directament els cartrons guanyadors.';

    const iconEl = ticketTrackerStatus.querySelector('.ticket-state-icon');
    const textEl = ticketTrackerStatus.querySelector('.ticket-state-text');
    if (iconEl) iconEl.textContent = state === 'loaded' ? '✔' : '✖';
    if (textEl) {
      textEl.textContent = text;
    } else {
      ticketTrackerStatus.textContent = text;
    }
  }

  function renderWinningTicketsList() {
    if (!winningTicketList || !winningTicketEmpty) return;

    winningTicketList.innerHTML = '';
    const winners = winningOrder.map((idx) => ticketCatalog?.tickets?.[idx]).filter(Boolean);

    if (!winners.length) {
      winningTicketEmpty.hidden = false;
      return;
    }

    winningTicketEmpty.hidden = true;
    winners.slice().reverse().forEach((ticket) => {
      const li = document.createElement('li');
      li.textContent = `${ticket.ticketId} · ${ticket.hash}`;
      winningTicketList.appendChild(li);
    });
  }

  function hashStringFNV1a(input) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0);
  }

  function ticketHashFromNumbers(nums) {
    const fingerprint = nums.join(',');
    const n = hashStringFNV1a(fingerprint);
    return `Q${n.toString(36).toUpperCase().padStart(7, '0')}`;
  }

  function setTicketImportStatus(message, tone = 'info') {
    if (!ticketImportStatus) return;
    ticketImportStatus.textContent = message;
    ticketImportStatus.dataset.tone = tone;
  }

  function updateStats() {
    if (remainingLabel) remainingLabel.textContent = `Restants: ${remaining.length}`;
    if (drawnLabel) drawnLabel.textContent = `Trets: ${drawn.length}`;
    if (lastNumberLabel) {
      if (drawn.length === 0) {
        lastNumberLabel.textContent = 'Preparat per començar';
      } else if (remaining.length === 0) {
        lastNumberLabel.textContent = 'Partida completada (90/90)';
      } else {
        lastNumberLabel.textContent = 'Últim número';
      }
    }
  }

  async function refreshCameraDevices(preferredDeviceId = null) {
    if (!camSelect) return [];
    const savedDeviceId = preferredDeviceId !== null
      ? preferredDeviceId
      : (camSelect.value || getStoredValue(CAMERA_DEVICE_KEY) || '');

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      camSelect.innerHTML = '<option value="">Càmera predeterminada</option>';
      return [];
    }

    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');

      camSelect.innerHTML = '';
      if (videoInputs.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Cap càmera detectada';
        camSelect.appendChild(opt);
        return [];
      }

      const defaultOpt = document.createElement('option');
      defaultOpt.value = '';
      defaultOpt.textContent = 'Càmera predeterminada (automàtica)';
      camSelect.appendChild(defaultOpt);

      let matchedSaved = false;
      videoInputs.forEach((device, idx) => {
        const opt = document.createElement('option');
        opt.value = device.deviceId || '';
        opt.textContent = device.label || `Càmera ${idx + 1}`;
        if (!device.deviceId) {
          opt.disabled = true;
        } else if (device.deviceId === savedDeviceId) {
          matchedSaved = true;
        }
        camSelect.appendChild(opt);
      });

      camSelect.value = matchedSaved ? savedDeviceId : '';
      return videoInputs;
    } catch (err) {
      camSelect.innerHTML = '<option value="">Càmera predeterminada</option>';
      return [];
    }
  }

  async function onCameraSelectionChange() {
    if (!camSelect) return;
    setStoredValue(CAMERA_DEVICE_KEY, camSelect.value || '');
    if (cameraStream) {
      stopCamera();
      await startCamera();
    }
  }

  function initCameraZoom() {
    const raw = getStoredValue(CAMERA_ZOOM_KEY);
    const parsed = Number.parseFloat(raw || '1');
    setCameraZoom(Number.isFinite(parsed) ? parsed : 1, { persist: false });
  }

  function setCameraZoom(rawValue, { persist = true } = {}) {
    const num = Number.parseFloat(String(rawValue));
    const clamped = Number.isFinite(num) ? Math.max(1, Math.min(4, num)) : 1;
    cameraZoom = Math.round(clamped * 100) / 100;

    if (camZoomInput) {
      camZoomInput.value = String(cameraZoom);
    }
    if (camZoomValue) {
      const formatted = cameraZoom.toFixed(2).replace(/\.00$/, '.0').replace(/(\.\d)0$/, '$1');
      camZoomValue.textContent = `${formatted}×`;
    }
    if (camPreview) {
      camPreview.style.transform = cameraZoom > 1 ? `scale(${cameraZoom})` : '';
    }
    if (persist) {
      setStoredValue(CAMERA_ZOOM_KEY, String(cameraZoom));
    }
  }

  async function requestVideoStream(selectedDeviceId) {
    const resolutionPrefs = {
      width: { ideal: 1280 },
      height: { ideal: 720 },
    };

    if (selectedDeviceId) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { deviceId: { exact: selectedDeviceId }, ...resolutionPrefs },
        });
        return { stream, usedFallback: false };
      } catch (err) {
        if (err?.name !== 'OverconstrainedError' && err?.name !== 'NotFoundError') {
          throw err;
        }
        setStoredValue(CAMERA_DEVICE_KEY, '');
      }
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, ...resolutionPrefs },
    });
    return { stream, usedFallback: Boolean(selectedDeviceId) };
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setOcrStatus('Aquest navegador no suporta càmera.', 'error');
      return;
    }
    try {
      const selectedDeviceId = camSelect?.value || getStoredValue(CAMERA_DEVICE_KEY) || '';
      const { stream, usedFallback } = await requestVideoStream(selectedDeviceId);
      cameraStream = stream;
      if (camPreview) {
        camPreview.srcObject = stream;
        await camPreview.play();
      }
      if (startCamBtn) startCamBtn.disabled = true;
      if (stopCamBtn) stopCamBtn.disabled = false;
      if (ocrReadBtn) ocrReadBtn.disabled = false;

      const activeTrack = stream.getVideoTracks?.()[0];
      const activeDeviceId = (!usedFallback && selectedDeviceId)
        ? selectedDeviceId
        : (activeTrack?.getSettings?.()?.deviceId || '');
      await refreshCameraDevices(activeDeviceId);
      if (camSelect?.value) {
        setStoredValue(CAMERA_DEVICE_KEY, camSelect.value);
      }

      setOcrStatus('Càmera activa. Apunta al número i prem "Llegeix número del bombo".', 'success');
    } catch (err) {
      setOcrStatus('No s\'ha pogut activar la càmera. Revisa els permisos.', 'error');
    }
  }

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      cameraStream = null;
    }
    if (camPreview) {
      camPreview.pause();
      camPreview.srcObject = null;
    }
    if (startCamBtn) startCamBtn.disabled = false;
    if (stopCamBtn) stopCamBtn.disabled = true;
    if (ocrReadBtn) ocrReadBtn.disabled = true;
  }

  function initMode() {
    const storedMode = getStoredValue(MODE_KEY);
    const initialMode = storedMode === 'camera' ? 'camera' : 'random';
    setMode(initialMode);
  }

  function setMode(mode) {
    const normalized = OCR_ENABLED && mode === 'camera' ? 'camera' : 'random';
    currentMode = normalized;
    setStoredValue(MODE_KEY, normalized);

    const isCameraMode = normalized === 'camera';
    randomPanel?.classList.toggle('hidden-panel', isCameraMode);
    cameraPanel?.classList.toggle('hidden-panel', !isCameraMode);
    updateModeToggleUI(normalized);

    if (isCameraMode) {
      stopDrawAnimation();
      void refreshCameraDevices();
      setOcrStatus('Mode bombo + OCR actiu. Inicia la càmera per llegir números.', 'info');
    } else {
      stopCamera();
      pendingDetectedNumber = null;
      updateSuggestionButton();
      setOcrStatus('Mode aleatori actiu.', 'info');
    }

    closeTopMenu();
  }

  async function getOcrWorker() {
    if (!OCR_ENABLED) return null;
    if (ocrWorker) return ocrWorker;
    if (ocrWorkerPromise) return ocrWorkerPromise;

    if (typeof window.Tesseract?.createWorker !== 'function') {
      return null;
    }

    ocrWorkerPromise = (async () => {
      try {
        const worker = await window.Tesseract.createWorker('eng');
        if (typeof worker.setParameters === 'function') {
          await worker.setParameters({
            tessedit_char_whitelist: '0123456789',
            preserve_interword_spaces: '0',
            user_defined_dpi: '300',
          });
        }
        ocrWorker = worker;
        return worker;
      } catch (err) {
        ocrWorkerPromise = null;
        throw err;
      }
    })();

    return ocrWorkerPromise;
  }

  async function terminateOcrWorker() {
    const workerToClose = ocrWorker;
    ocrWorker = null;
    ocrWorkerPromise = null;
    if (workerToClose && typeof workerToClose.terminate === 'function') {
      try {
        await workerToClose.terminate();
      } catch (err) {
        // Ignora errors en tancar
      }
    }
  }

  async function recognizeVariant(worker, variant) {
    if (worker) {
      if (typeof worker.setParameters === 'function') {
        await worker.setParameters({
          tessedit_pageseg_mode: String(variant.psm),
        });
      }
      return worker.recognize(variant.canvas);
    }

    // Fallback si només hi ha Tesseract.recognize (p. ex. entorn reduït)
    return window.Tesseract.recognize(variant.canvas, 'eng', {
      tessedit_pageseg_mode: variant.psm,
      tessedit_char_whitelist: '0123456789',
      preserve_interword_spaces: '0',
      user_defined_dpi: '300',
    });
  }

  async function detectNumberFromCamera() {
    if (!OCR_ENABLED) {
      setOcrStatus('OCR desactivat en aquesta versió.', 'warn');
      return;
    }
    if (readingOcr || !camPreview || !camCapture || !cameraStream) {
      return;
    }
    if (typeof window.Tesseract === 'undefined') {
      const msg = navigator.onLine === false
        ? 'Llibreria OCR no disponible sense connexió a internet.'
        : 'Llibreria OCR no disponible. Comprova la connexió o el bloquejador.';
      setOcrStatus(msg, 'error');
      return;
    }

    readingOcr = true;
    if (ocrReadBtn) ocrReadBtn.disabled = true;
    setOcrStatus('Llegint número...', 'info');

    try {
      const ctx = camCapture.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        throw new Error('Canvas no disponible');
      }

      camCapture.width = camPreview.videoWidth || 640;
      camCapture.height = camPreview.videoHeight || 480;
      ctx.drawImage(camPreview, 0, 0, camCapture.width, camCapture.height);

      const roi = createCenterRoiCanvas(camCapture, camPreview, ocrTargetBox, camFrame);
      const variants = buildOcrVariants(roi);
      const worker = await getOcrWorker();

      const results = [];
      const usedVariants = [];
      const fastCount = Math.min(2, variants.length);

      for (let i = 0; i < fastCount; i += 1) {
        results.push(await recognizeVariant(worker, variants[i]));
        usedVariants.push(variants[i]);
      }

      let candidate = pickBestCandidate(results, usedVariants);
      if (!candidate || candidate.confidence < OCR_EARLY_EXIT_CONFIDENCE) {
        for (let i = fastCount; i < variants.length; i += 1) {
          results.push(await recognizeVariant(worker, variants[i]));
          usedVariants.push(variants[i]);
        }
        candidate = pickBestCandidate(results, usedVariants);
      }

      if (!candidate) {
        pendingDetectedNumber = null;
        updateSuggestionButton();
        setOcrStatus('No s\'ha detectat cap número vàlid (1-90). Torna-ho a provar.', 'warn');
        return;
      }

      const alreadyDrawn = !remaining.includes(candidate.value);
      if (alreadyDrawn) {
        pendingDetectedNumber = null;
        updateSuggestionButton();
        setOcrStatus(`Detectat ${candidate.value}, però ja ha sortit.`, 'warn');
        return;
      }

      const confidenceText = Number.isFinite(candidate.confidence)
        ? ` (confiança ${Math.round(candidate.confidence)}%)`
        : '';

      if (ocrAutoMark?.checked && candidate.confidence >= OCR_AUTO_MARK_MIN_CONFIDENCE) {
        markDrawnNumber(candidate.value);
        pendingDetectedNumber = null;
        updateSuggestionButton();
        setOcrStatus(`Número ${candidate.value} marcat automàticament${confidenceText}.`, 'success');
      } else {
        pendingDetectedNumber = candidate.value;
        updateSuggestionButton();
        setOcrStatus(`Suggeriment: ${candidate.value}${confidenceText}. Prem "Marcar número suggerit".`, 'success');
      }
    } catch (err) {
      pendingDetectedNumber = null;
      updateSuggestionButton();
      setOcrStatus('Error en la lectura OCR. Torna-ho a provar.', 'error');
    } finally {
      readingOcr = false;
      if (ocrReadBtn) ocrReadBtn.disabled = !cameraStream;
    }
  }

  function computeCoverCropRect(srcW, srcH, viewW, viewH, targetBoxPx, zoom = 1) {
    const safeZoom = Number.isFinite(zoom) && zoom >= 1 ? zoom : 1;

    if (!viewW || !viewH || !targetBoxPx) {
      const side = Math.max(32, Math.floor((Math.min(srcW, srcH) * 0.55) / safeZoom));
      return {
        sx: Math.floor((srcW - side) / 2),
        sy: Math.floor((srcH - side) / 2),
        sw: side,
        sh: side,
      };
    }

    // .cam-preview usa object-fit: cover i transform: scale(zoom) centrat
    const scale = Math.max(viewW / srcW, viewH / srcH) * safeZoom;
    const sideInSource = Math.round(targetBoxPx / scale);
    const clampedSide = Math.max(32, Math.min(srcW, srcH, sideInSource));

    return {
      sx: Math.floor((srcW - clampedSide) / 2),
      sy: Math.floor((srcH - clampedSide) / 2),
      sw: clampedSide,
      sh: clampedSide,
    };
  }

  function createCenterRoiCanvas(sourceCanvas, previewEl, targetBoxEl, frameEl) {
    const srcW = sourceCanvas.width;
    const srcH = sourceCanvas.height;
    const frameRect = (frameEl || previewEl)?.getBoundingClientRect?.();
    const boxRect = targetBoxEl?.getBoundingClientRect?.();
    const rect = computeCoverCropRect(
      srcW,
      srcH,
      frameRect?.width || 0,
      frameRect?.height || 0,
      boxRect?.width || 0,
      cameraZoom
    );

    const roiCanvas = document.createElement('canvas');
    roiCanvas.width = OCR_ROI_SIZE;
    roiCanvas.height = OCR_ROI_SIZE;
    const roiCtx = roiCanvas.getContext('2d', { willReadFrequently: true });
    if (!roiCtx) return sourceCanvas;

    const innerSize = OCR_ROI_SIZE - 2 * OCR_INNER_PADDING;
    roiCtx.fillStyle = '#ffffff';
    roiCtx.fillRect(0, 0, OCR_ROI_SIZE, OCR_ROI_SIZE);
    roiCtx.imageSmoothingEnabled = true;
    roiCtx.imageSmoothingQuality = 'high';
    roiCtx.drawImage(
      sourceCanvas,
      rect.sx,
      rect.sy,
      rect.sw,
      rect.sh,
      OCR_INNER_PADDING,
      OCR_INNER_PADDING,
      innerSize,
      innerSize
    );
    return roiCanvas;
  }

  function buildOcrVariants(baseCanvas) {
    return [
      { canvas: createPreprocessedCanvas(baseCanvas, { mode: 'otsu' }), psm: 7, weight: 1.4 },
      { canvas: createPreprocessedCanvas(baseCanvas, { mode: 'gray' }), psm: 8, weight: 1.2 },
      { canvas: createPreprocessedCanvas(baseCanvas, { mode: 'invert-otsu' }), psm: 7, weight: 1.3 },
      { canvas: createPreprocessedCanvas(baseCanvas, { mode: 'threshold' }), psm: 8, weight: 1.15 },
      { canvas: createPreprocessedCanvas(baseCanvas, { mode: 'otsu' }), psm: 10, weight: 1.0 },
    ];
  }

  function computeOtsuThreshold(histogram, totalPixels) {
    if (!totalPixels) return 128;

    let sum = 0;
    for (let i = 0; i < 256; i += 1) {
      sum += i * histogram[i];
    }

    let sumB = 0;
    let wB = 0;
    let maxVariance = 0;
    let bestThreshold = 128;

    for (let t = 0; t < 256; t += 1) {
      wB += histogram[t];
      if (wB === 0) continue;
      const wF = totalPixels - wB;
      if (wF === 0) break;

      sumB += t * histogram[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const betweenVariance = wB * wF * (mB - mF) * (mB - mF);

      if (betweenVariance > maxVariance) {
        maxVariance = betweenVariance;
        bestThreshold = t;
      }
    }

    return bestThreshold;
  }

  function createPreprocessedCanvas(baseCanvas, options) {
    const out = document.createElement('canvas');
    out.width = baseCanvas.width;
    out.height = baseCanvas.height;
    const outCtx = out.getContext('2d', { willReadFrequently: true });
    if (!outCtx) return baseCanvas;

    outCtx.drawImage(baseCanvas, 0, 0);
    const img = outCtx.getImageData(0, 0, out.width, out.height);
    const data = img.data;
    const w = out.width;
    const h = out.height;
    const cx = w / 2;
    const cy = h / 2;
    const margin = Math.round(Math.min(w, h) * (OCR_INNER_PADDING / OCR_ROI_SIZE));
    const radius = Math.max(8, Math.min(w, h) / 2 - margin);
    const r2 = radius * radius;

    const lums = new Uint8Array(w * h);
    const insideMask = new Uint8Array(w * h);
    const histogram = new Uint32Array(256);
    let insideCount = 0;

    for (let y = 0; y < h; y += 1) {
      const dy = y - cy;
      for (let x = 0; x < w; x += 1) {
        const idx = y * w + x;
        const p = idx * 4;
        const lum = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
        lums[idx] = lum;
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          insideMask[idx] = 1;
          histogram[lum] += 1;
          insideCount += 1;
        }
      }
    }

    const adaptiveThreshold = (options.mode === 'otsu' || options.mode === 'invert-otsu')
      ? computeOtsuThreshold(histogram, insideCount)
      : 145;

    for (let idx = 0; idx < lums.length; idx += 1) {
      const p = idx * 4;
      // Neteja tot el que queda fora del cercle guia per evitar soroll del bombo
      if (!insideMask[idx]) {
        data[p] = 255;
        data[p + 1] = 255;
        data[p + 2] = 255;
        continue;
      }

      const lum = lums[idx];
      if (options.mode === 'gray') {
        const enhanced = clamp8((lum - 128) * 1.6 + 128);
        data[p] = enhanced;
        data[p + 1] = enhanced;
        data[p + 2] = enhanced;
      } else if (options.mode === 'otsu') {
        const bw = lum > adaptiveThreshold ? 255 : 0;
        data[p] = bw;
        data[p + 1] = bw;
        data[p + 2] = bw;
      } else if (options.mode === 'invert-otsu') {
        const bw = lum > adaptiveThreshold ? 0 : 255;
        data[p] = bw;
        data[p + 1] = bw;
        data[p + 2] = bw;
      } else if (options.mode === 'threshold') {
        const bw = lum > 145 ? 255 : 0;
        data[p] = bw;
        data[p + 1] = bw;
        data[p + 2] = bw;
      }
    }

    outCtx.putImageData(img, 0, 0);
    return out;
  }

  function pickBestCandidate(results, variants) {
    const scoreMap = new Map();

    results.forEach((result, idx) => {
      const variant = variants[idx];
      if (!variant) return;
      const entries = extractCandidatesFromResult(result?.data);
      entries.forEach((entry) => {
        const key = entry.value;
        const prev = scoreMap.get(key) || { score: 0, topConfidence: 0, hits: 0 };
        const weighted = entry.confidence * variant.weight;
        prev.score += weighted;
        prev.hits += 1;
        prev.topConfidence = Math.max(prev.topConfidence, entry.confidence);
        scoreMap.set(key, prev);
      });
    });

    if (!scoreMap.size) return null;

    let bestValue = null;
    let best = null;
    scoreMap.forEach((meta, value) => {
      if (!best || meta.score > best.score || (meta.score === best.score && meta.topConfidence > best.topConfidence)) {
        bestValue = value;
        best = meta;
      }
    });

    if (!best || !Number.isInteger(bestValue)) return null;
    return {
      value: bestValue,
      confidence: Math.min(99, Math.round(best.topConfidence + Math.min(15, (best.hits - 1) * 7))),
    };
  }

  function extractCandidatesFromResult(data) {
    const bestPerValue = new Map();
    const words = Array.isArray(data?.words) ? data.words : [];

    words.forEach((word) => {
      const pieces = extractBoundedNumbers(String(word.text || ''));
      const confidence = clampConfidence(Number(word.confidence || 0));
      pieces.forEach((value) => {
        const prev = bestPerValue.get(value) ?? -1;
        if (confidence > prev) {
          bestPerValue.set(value, confidence);
        }
      });
    });

    // Només recorre a data.text si words no ha trobat cap candidat vàlid
    if (bestPerValue.size === 0) {
      extractBoundedNumbers(String(data?.text || '')).forEach((value) => {
        if (!bestPerValue.has(value)) {
          bestPerValue.set(value, 40);
        }
      });
    }

    return Array.from(bestPerValue, ([value, confidence]) => ({ value, confidence }));
  }

  function extractBoundedNumbers(text) {
    const tokens = String(text || '').match(/\d+/g) || [];
    const seen = new Set();

    tokens.forEach((token) => {
      if (token.length > 2) return;
      const value = Number.parseInt(token, 10);
      if (Number.isInteger(value) && value >= 1 && value <= TOTAL) {
        seen.add(value);
      }
    });

    return Array.from(seen);
  }

  function clamp8(v) {
    return Math.max(0, Math.min(255, v));
  }

  function clampConfidence(v) {
    if (!Number.isFinite(v)) return 0;
    return Math.max(0, Math.min(99, v));
  }

  function confirmSuggestedNumber() {
    if (!Number.isInteger(pendingDetectedNumber)) {
      setOcrStatus('No hi ha cap número pendent de confirmar.', 'warn');
      return;
    }

    const num = pendingDetectedNumber;
    const ok = markDrawnNumber(num);
    if (!ok) {
      setOcrStatus(`No s'ha pogut marcar el número ${num}.`, 'warn');
    } else {
      setOcrStatus(`Número ${num} marcat correctament.`, 'success');
    }
    pendingDetectedNumber = null;
    updateSuggestionButton();
  }

  function updateSuggestionButton() {
    if (!ocrConfirmBtn) return;
    const hasPending = Number.isInteger(pendingDetectedNumber);
    ocrConfirmBtn.hidden = !hasPending;
    ocrConfirmBtn.disabled = !hasPending;
    if (hasPending) {
      ocrConfirmBtn.textContent = `Marcar número suggerit (${pendingDetectedNumber})`;
    } else {
      ocrConfirmBtn.textContent = 'Marcar número suggerit';
    }
  }

  function setOcrStatus(message, tone = 'info') {
    if (!ocrStatus) return;
    ocrStatus.textContent = message;
    ocrStatus.dataset.tone = tone;
  }

  async function playDrawAnimation(durationMs) {
    if (!current || durationMs <= 0) return true;
    clearDrawAnimationTimer();
    const runId = ++drawAnimationRunId;
    current.classList.add('is-drawing');

    const start = performance.now();
    while (performance.now() - start < durationMs && runId === drawAnimationRunId) {
      const elapsed = performance.now() - start;
      const progress = Math.min(1, elapsed / durationMs);
      const delay = Math.round(55 + (progress * progress * 360));
      const fake = 1 + Math.floor(Math.random() * TOTAL);
      current.textContent = String(fake);
      await new Promise((resolve) => {
        drawAnimationResolve = resolve;
        drawAnimationTimeout = window.setTimeout(() => {
          drawAnimationResolve = null;
          resolve();
        }, delay);
      });
    }

    if (runId !== drawAnimationRunId) {
      return false;
    }

    clearDrawAnimationTimer();
    return true;
  }

  function clearDrawAnimationTimer() {
    drawAnimationRunId += 1;
    if (drawAnimationTimeout) {
      clearTimeout(drawAnimationTimeout);
      drawAnimationTimeout = null;
    }
    if (drawAnimationResolve) {
      const resolve = drawAnimationResolve;
      drawAnimationResolve = null;
      resolve();
    }
    current?.classList.remove('is-drawing');
  }

  function stopDrawAnimation() {
    activeDrawToken += 1;
    drawingInProgress = false;
    clearDrawAnimationTimer();
  }

  function setDrawButtonLabel(text) {
    if (!drawBtn) return;
    drawBtn.textContent = text;
  }

  function shouldHandleDrawShortcut(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return true;
    const tag = target.tagName;
    if (target.isContentEditable) return false;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') {
      return false;
    }
    return true;
  }

  function toggleTopMenu() {
    if (!topMenu || !menuToggle) return;
    const nextHidden = !topMenu.hidden;
    topMenu.hidden = nextHidden;
    menuToggle.setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
    if (!nextHidden) {
      renderWinningTicketsList();
    }
  }

  function closeTopMenu({ restoreFocus = false } = {}) {
    if (!topMenu || !menuToggle) return;
    const wasOpen = !topMenu.hidden;
    topMenu.hidden = true;
    menuToggle.setAttribute('aria-expanded', 'false');
    if (winningTicketsPanel && showWinningTicketsBtn) {
      winningTicketsPanel.hidden = true;
      showWinningTicketsBtn.setAttribute('aria-expanded', 'false');
    }
    if (restoreFocus && wasOpen) {
      menuToggle.focus();
    }
  }

  function onThemeToggleClick(value) {
    const finalValue = value === 'light' || value === 'dark' ? value : 'auto';
    setStoredValue(THEME_KEY, finalValue);
    applyThemePreference(finalValue);
    updateThemeToggleUI(finalValue);
    closeTopMenu();
  }

  function updateThemeToggleUI(pref) {
    if (themeAutoInput) themeAutoInput.checked = pref === 'auto';
    if (themeDarkInput) themeDarkInput.checked = pref === 'dark';
    if (themeLightInput) themeLightInput.checked = pref === 'light';
  }

  function updateModeToggleUI(mode) {
    if (modeAutoInput) modeAutoInput.checked = mode === 'random';
    if (modeWebcamInput) modeWebcamInput.checked = OCR_ENABLED && mode === 'camera';
  }

  // Inicialitza i commuta el tema (auto/clar/fosc)
  function initTheme() {
    const saved = getStoredValue(THEME_KEY);
    const initial = saved === 'light' || saved === 'dark' || saved === 'auto' ? saved : 'auto';
    applyThemePreference(initial);
    setStoredValue(THEME_KEY, initial);
    updateThemeToggleUI(initial);

    const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    if (media?.addEventListener) {
      media.addEventListener('change', () => {
        const currentPref = getStoredValue(THEME_KEY) || 'auto';
        if (currentPref === 'auto') {
          applyThemePreference('auto');
        }
      });
    }
  }

  function applyThemePreference(pref) {
    if (pref === 'light' || pref === 'dark') {
      applyTheme(pref);
      return;
    }
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(prefersDark ? 'dark' : 'light');
  }

  function applyTheme(mode) {
    const isLight = mode === 'light';
    document.body.classList.toggle('theme-light', isLight);
  }

  function getStoredValue(key) {
    try {
      return localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function setStoredValue(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (err) {
      // Ignora errors d'emmagatzematge
    }
  }

  // API exposada per a proves automatitzades
  window.__quinaApp = {
    getState: () => ({
      remaining: [...remaining],
      drawn: [...drawn],
      currentMode,
      drawingInProgress,
      pendingDetectedNumber,
    }),
    getTicketTrackingState: () => ({
      hasCatalog: Boolean(ticketCatalog?.tickets?.length),
      totalTickets: ticketCatalog?.ticketCount || 0,
      completedTickets: winningTicketIndexes.size,
      latestCompleted: winningOrder.slice(-8).map((idx) => ticketCatalog.tickets[idx]?.ticketId).filter(Boolean),
      latestCompletedHashes: winningOrder.slice(-8).map((idx) => ticketCatalog.tickets[idx]?.hash).filter(Boolean),
    }),
    importTicketCatalog,
    drawNumber,
    markDrawnNumber,
    resetGame,
    setMode,
    startCamera,
    stopCamera,
    refreshCameraDevices,
    setCameraZoom,
    detectNumberFromCamera,
    confirmSuggestedNumber,
    extractBoundedNumbers,
    extractCandidatesFromResult,
    pickBestCandidate,
    computeCoverCropRect,
    computeOtsuThreshold,
    createCenterRoiCanvas,
    createPreprocessedCanvas,
    buildOcrVariants,
    terminateOcrWorker,
  };
})();
