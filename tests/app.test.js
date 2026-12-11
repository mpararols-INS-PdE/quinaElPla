(() => {
  const { test, assert, assertEqual, assertDeepEqual, sleep, loadIframe, reloadIframe } = window.__TestHarness;

  function resetStorage(win) {
    win.localStorage.clear();
  }

  test('1.1 Animació: cancel·lar amb resetGame() evita números fantasma', async () => {
    localStorage.clear();
    const iframe = await loadIframe('/index.html');
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    win.__quinaTestConfig = { drawAnimationMs: 350 };

    // Cancel·la amb resetGame() a mitja animació
    const drawPromise1 = win.__quinaApp.drawNumber();
    assertEqual(win.__quinaApp.getState().drawingInProgress, true, 'Hauria d\'estar dibuixant');
    await sleep(40);
    win.__quinaApp.resetGame();
    await drawPromise1;
    await sleep(40);

    let state = win.__quinaApp.getState();
    assertEqual(state.drawn.length, 0, 'Cap número hauria de sortir després de resetGame()');
    assertEqual(state.drawingInProgress, false, 'drawingInProgress hauria de ser false');
    assertEqual(doc.getElementById('current-number').textContent, '--', 'Marcador hauria de ser --');
    assertEqual(doc.getElementById('draw-btn').disabled, false, 'Botó de sorteig hauria de quedar actiu');

    // Execució normal completa
    win.__quinaTestConfig.drawAnimationMs = 30;
    await win.__quinaApp.drawNumber();
    state = win.__quinaApp.getState();
    assertEqual(state.drawn.length, 1, 'Hauria d\'extreure exactament 1 número en completar');
    assertEqual(state.remaining.length, 89, 'Haurien de quedar 89 números');
  });

  test('1.1 Animació: reiniciar i començar un nou sorteig immediatament no corromp el nou sorteig', async () => {
    localStorage.clear();
    const iframe = await loadIframe('/index.html');
    const win = iframe.contentWindow;
    win.__quinaTestConfig = { drawAnimationMs: 300 };

    const p1 = win.__quinaApp.drawNumber();
    await sleep(30);
    win.__quinaApp.resetGame();
    win.__quinaTestConfig.drawAnimationMs = 120;
    const p2 = win.__quinaApp.drawNumber();
    await Promise.all([p1, p2]);

    const state = win.__quinaApp.getState();
    assertEqual(state.drawn.length, 1, 'Només el segon sorteig hauria de comptar');
    assertEqual(state.drawingInProgress, false, 'drawingInProgress hauria de quedar false en acabar el 2n');
  });

  test('1.2 Persistència: guarda els números trets a localStorage, restaura en recarregar i gestiona fi de partida', async () => {
    localStorage.clear();
    const iframe = await loadIframe('/index.html');
    let win = iframe.contentWindow;
    let doc = iframe.contentDocument;

    assertEqual(win.__quinaApp.markDrawnNumber(7), true, 'Marca 7');
    assertEqual(win.__quinaApp.markDrawnNumber(42), true, 'Marca 42');
    assertEqual(win.__quinaApp.markDrawnNumber(88), true, 'Marca 88');
    assertDeepEqual(JSON.parse(win.localStorage.getItem('quina-drawn-numbers')), [7, 42, 88], 'localStorage desat');

    // Comprova enllaç segur a cartons.html
    const link = doc.querySelector('a[href="cartons.html"]');
    assert(link, 'Existeix enllaç a cartons.html');
    assertEqual(link.getAttribute('target'), '_blank', 'Obre cartons en pestanya nova');
    assert((link.getAttribute('rel') || '').includes('noopener'), 'Té rel=noopener');

    await reloadIframe(iframe);
    win = iframe.contentWindow;
    doc = iframe.contentDocument;

    const restored = win.__quinaApp.getState();
    assertDeepEqual(restored.drawn, [7, 42, 88], 'Restaura els números trets');
    assertEqual(restored.remaining.length, 87, 'Restaura 87 restants');
    assertEqual(doc.getElementById('current-number').textContent, '88', 'Mostra l\'últim número');
    assert(doc.querySelector('.cell[data-number="42"]').classList.contains('drawn'), 'Cel·la 42 marcada');
    assertEqual(doc.getElementById('remaining').textContent, 'Restants: 87', 'Comptador restants');
    assertEqual(doc.getElementById('drawn-count').textContent, 'Trets: 3', 'Comptador trets');

    // Completa fins a 90 números
    for (let n = 1; n <= 90; n += 1) {
      win.__quinaApp.markDrawnNumber(n, { animate: false });
    }
    assertEqual(win.__quinaApp.getState().remaining.length, 0, '0 restants');
    assertEqual(doc.getElementById('draw-btn').disabled, true, 'Botó deshabilitat en arribar a 90');
    assertEqual(doc.getElementById('last-number-label').textContent, 'Partida completada (90/90)', 'Etiqueta de final');
    await win.__quinaApp.drawNumber();
    assertEqual(doc.getElementById('current-number').textContent, 'Fi', 'Mostra Fi si es reintenta amb 0');

    // Reset neteja persistència
    win.__quinaApp.resetGame();
    assertDeepEqual(JSON.parse(win.localStorage.getItem('quina-drawn-numbers')), [], 'localStorage buit després de reset');
  });

  test('1.3 Seguiment per fingerprint: detecta quines dels cartrons generats', async () => {
    localStorage.clear();
    localStorage.setItem('quina-ticket-catalog-v1', JSON.stringify({
      version: 1,
      createdAt: new Date().toISOString(),
      pageCount: 1,
      ticketCount: 2,
      tickets: [
        { ticketId: 'F1-C1', fingerprint: '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15', numbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
        { ticketId: 'F1-C2', fingerprint: '16,17,18,19,20,21,22,23,24,25,26,27,28,29,30', numbers: [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30] },
      ],
    }));

    const iframe = await loadIframe('/index.html');
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;

    let tracker = win.__quinaApp.getTicketTrackingState();
    assertEqual(tracker.hasCatalog, true, 'Carrega catàleg de cartrons');
    assertEqual(tracker.totalTickets, 2, 'Detecta 2 cartrons');
    assertEqual(tracker.completedTickets, 0, 'Inicialment sense quina');

    for (let n = 1; n <= 14; n += 1) {
      assertEqual(win.__quinaApp.markDrawnNumber(n), true, `Marca ${n}`);
    }
    tracker = win.__quinaApp.getTicketTrackingState();
    assertEqual(tracker.completedTickets, 0, 'Encara no és quina amb 14/15');

    assertEqual(win.__quinaApp.markDrawnNumber(15), true, 'Marca 15');
    tracker = win.__quinaApp.getTicketTrackingState();
    assertEqual(tracker.completedTickets, 1, 'Completa 1 cartró');
    assertDeepEqual(tracker.latestCompleted, ['F1-C1'], 'Registra l\'id del cartró completat');
    assertEqual(doc.querySelectorAll('#winning-ticket-list li').length, 1, 'Mostra 1 cartró guanyador al menú');
    assert(doc.querySelector('#winning-ticket-list li').textContent.includes('Q'), 'Mostra el hash del cartró guanyador');

    assert(doc.getElementById('ticket-tracker-status').textContent.includes('Quines detectades: 1/2'), 'UI mostra progrés 1/2');
  });

  test('1.3 Importació de set: permet carregar un JSON i activar el seguiment', async () => {
    localStorage.clear();
    const iframe = await loadIframe('/index.html');
    const win = iframe.contentWindow;

    let tracker = win.__quinaApp.getTicketTrackingState();
    assertEqual(tracker.hasCatalog, false, 'Sense catàleg inicial');

    const imported = win.__quinaApp.importTicketCatalog({
      version: 1,
      tickets: [
        { ticketId: 'F10-C4', numbers: [3, 5, 8, 11, 14, 17, 21, 33, 40, 45, 50, 63, 72, 81, 90] },
      ],
    });
    assertEqual(imported, true, 'Importació correcta');

    tracker = win.__quinaApp.getTicketTrackingState();
    assertEqual(tracker.hasCatalog, true, 'Catàleg disponible després d\'importar');
    assertEqual(tracker.totalTickets, 1, '1 cartró importat');

    [3, 5, 8, 11, 14, 17, 21, 33, 40, 45, 50, 63, 72, 81, 90].forEach((n) => {
      win.__quinaApp.markDrawnNumber(n);
    });

    tracker = win.__quinaApp.getTicketTrackingState();
    assertEqual(tracker.completedTickets, 1, 'Quina detectada en completar els 15 números');
    assertDeepEqual(tracker.latestCompleted, ['F10-C4'], 'Retorna el cartró importat completat');
  });

  test('1.4 OCR desactivat: no permet mode càmera', async () => {
    localStorage.clear();
    const iframe = await loadIframe('/index.html');
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;

    win.__quinaApp.setMode('camera');
    const state = win.__quinaApp.getState();
    assertEqual(state.currentMode, 'random', 'Força mode aleatori quan OCR està desactivat');
    assertEqual(doc.getElementById('mode-opt-auto').checked, true, 'El selector queda en mode auto');
    assertEqual(doc.getElementById('mode-opt-webcam'), null, 'No hi ha opció webcam al DOM');
  });

  test('1.5 Mòbil: la graella de 90 números no desborda a 360px d\'amplada', async () => {
    localStorage.clear();
    const iframe = await loadIframe('/index.html', { width: 360, height: 800 });
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    const board = doc.getElementById('board');

    assert(board.scrollWidth <= board.clientWidth + 1,
      `Board desborda horitzontalment: scrollWidth=${board.scrollWidth}, clientWidth=${board.clientWidth}`);
    assert(doc.documentElement.scrollWidth <= win.innerWidth + 1,
      `Document desborda a 360px: scrollWidth=${doc.documentElement.scrollWidth}, innerWidth=${win.innerWidth}`);
  });

  test('2.3 i 2.4 Accessibilitat bàsica: aria-live i Escape retornen focus', async () => {
    localStorage.clear();
    const iframe = await loadIframe('/index.html');
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;

    // Tema per defecte Auto
    assertEqual(doc.getElementById('theme-opt-auto').checked, true, 'Tema per defecte és Auto');

    // Atributs aria-live
    assertEqual(doc.getElementById('current-number').getAttribute('aria-live'), 'polite', '#current-number aria-live');
    assertEqual(doc.getElementById('ticket-tracker-status').getAttribute('aria-live'), 'polite', '#ticket-tracker-status aria-live');

    // Escape retorna focus a menu-toggle quan el menú era obert
    const menuToggle = doc.getElementById('menu-toggle');
    const topMenu = doc.getElementById('top-menu');
    menuToggle.click();
    assertEqual(topMenu.hidden, false, 'Menú obert');
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assertEqual(topMenu.hidden, true, 'Menú tancat amb Escape');
    assertEqual(doc.activeElement, menuToggle, 'Focus retornat a menu-toggle');
    assert(doc.getElementById('draw-btn').textContent.includes('número'), 'Botó sorteig amb accent');
  });
})();
