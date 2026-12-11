(() => {
  const { test, assert, assertEqual, loadIframe } = window.__TestHarness;

  test('1.4 Generador: distribucioCounts() respecta totes les restriccions en 200 execucions', async () => {
    const iframe = await loadIframe('/cartons.html');
    const api = iframe.contentWindow.__quinaCartons;

    for (let i = 0; i < 200; i += 1) {
      const counts = api.distribucioCounts();
      assertEqual(counts.length, 6, '6 cartrons per bloc');
      for (let t = 0; t < 6; t += 1) {
        const sum = counts[t].reduce((a, b) => a + b, 0);
        assertEqual(sum, 15, `Cartró ${t} ha de sumar 15`);
        counts[t].forEach((n) => assert(n >= 1 && n <= 3, `Quantitat columna fora de [1,3]: ${n}`));
      }
      for (let c = 0; c < 9; c += 1) {
        let colSum = 0;
        for (let t = 0; t < 6; t += 1) colSum += counts[t][c];
        assertEqual(colSum, api.COL_TOTALS[c], `Suma columna ${c} ha de coincidir amb COL_TOTALS`);
      }
    }
  });

  test('1.4 Generador: assignaFilas() amb casos extrems i 500 proves garanteix 5 per fila sense repeticions', async () => {
    const iframe = await loadIframe('/cartons.html');
    const api = iframe.contentWindow.__quinaCartons;

    const extremeCases = [
      [3, 3, 3, 1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 3, 3, 3],
      [2, 2, 2, 2, 2, 2, 1, 1, 1],
      [3, 2, 2, 2, 2, 1, 1, 1, 1],
    ];

    for (const colCounts of extremeCases) {
      for (let k = 0; k < 50; k += 1) {
        const layout = api.assignaFilas(colCounts);
        const rowTotals = [0, 0, 0];
        for (let c = 0; c < 9; c += 1) {
          assertEqual(layout[c].length, colCounts[c], `Columna ${c} ha de tenir ${colCounts[c]} files`);
          assertEqual(new Set(layout[c]).size, layout[c].length, `Sense files duplicades a columna ${c}`);
          layout[c].forEach((r) => { rowTotals[r] += 1; });
        }
        assertEqual(rowTotals[0], 5, 'Fila 0 ha de tenir 5');
        assertEqual(rowTotals[1], 5, 'Fila 1 ha de tenir 5');
        assertEqual(rowTotals[2], 5, 'Fila 2 ha de tenir 5');
      }
    }

    for (let i = 0; i < 300; i += 1) {
      const counts = api.distribucioCounts();
      counts.forEach((colCounts) => {
        const layout = api.assignaFilas(colCounts);
        const rowTotals = [0, 0, 0];
        layout.forEach((rows) => rows.forEach((r) => { rowTotals[r] += 1; }));
        assert(rowTotals[0] === 5 && rowTotals[1] === 5 && rowTotals[2] === 5, 'Cada fila té 5 números');
      });
    }
  });

  test('1.4 Generador: 20 blocs (120 cartrons) compleixen totes les regles de Quina 90', async () => {
    const iframe = await loadIframe('/cartons.html');
    const api = iframe.contentWindow.__quinaCartons;
    const seenFingerprints = new Set();
    const seenNumberSets = new Set();

    for (let b = 0; b < 20; b += 1) {
      const tickets = api.generateBlocTickets(seenFingerprints);
      assertEqual(tickets.length, 6, 'Bloc té 6 cartrons');
      const allNums = new Set();
      tickets.forEach((grid, idx) => {
        assert(api.isValidTicket(grid), `Cartró ${idx} del bloc ${b} ha de ser vàlid`);
        const numbersFp = api.fingerprintNumbers(grid);
        assert(!seenNumberSets.has(numbersFp), `No s'ha de repetir el conjunt de 15 números (bloc ${b}, cartró ${idx})`);
        seenNumberSets.add(numbersFp);
        grid.forEach((row) => row.forEach((v) => { if (v !== null) allNums.add(v); }));
      });
      assertEqual(allNums.size, 90, 'Cada bloc conté els 90 números exactament una vegada');
    }
  });

  test('2.1, 2.2 i 2.4 cartons.html: sense html2pdf, límit de fulls, tema compartit i PDF vectorial vàlid', async () => {
    localStorage.setItem('quina-theme', 'dark');
    const iframe = await loadIframe('/cartons.html');
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    const api = win.__quinaCartons;

    assertEqual(typeof win.html2pdf, 'undefined', 'html2pdf redundant no s\'ha de carregar');
    assertEqual(typeof win.html2canvas, 'undefined', 'html2canvas no necessari amb PDF vectorial');
    assertEqual(doc.body.classList.contains('theme-light'), false, 'Respecta tema fosc compartit');

    // Límit de fulls
    assertEqual(api.clampBlocsCount(0).value, 1, 'Mínim 1');
    assertEqual(api.clampBlocsCount(999).value, 150, 'Màxim 150');
    assertEqual(api.clampBlocsCount(999).clamped, true, 'Marca clamped');

    // Generació DOM
    const input = doc.getElementById('num-blocs');
    input.value = '2';
    doc.getElementById('genera').click();
    assertEqual(doc.querySelectorAll('.fulla').length, 2, '2 fulls renderitzats');
    assertEqual(doc.querySelectorAll('.cartro').length, 12, '12 cartrons renderitzats');
    assertEqual(doc.querySelectorAll('.cartro-hash').length, 12, 'Cada cartró mostra hash per validació física');

    // Toggle icones
    const showIcons = doc.getElementById('show-icons');
    showIcons.checked = false;
    showIcons.dispatchEvent(new win.Event('change'));
    assertEqual(doc.querySelectorAll('.cella img').length, 0, 'Sense imatges quan es desactiva');
    assert(doc.querySelectorAll('.cella.empty-no-icon').length > 0, 'Cel·les buides amb classe empty-no-icon');

    // PDF vectorial amb jsPDF
    const blocs = [api.generateBlocTickets(), api.generateBlocTickets()];
    const pdf = await api.buildVectorPdf(blocs, { showIcons: false });
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    const header = String.fromCharCode(...bytes.slice(0, 5));
    assertEqual(header, '%PDF-', 'Capçalera PDF vàlida');
    assertEqual(pdf.getNumberOfPages(), 2, '2 pàgines al PDF');
    assert(bytes.length > 1000, 'PDF té contingut vectorial no buit');

    // Flux UI del botó Descarrega PDF (estat de càrrega i restauració de botons)
    const origSave = win.jspdf.jsPDF.API.save;
    let savedName = null;
    win.jspdf.jsPDF.API.save = function saveStub(name) { savedName = name; };
    try {
      doc.getElementById('download-pdf').click();
      assertEqual(doc.getElementById('download-pdf').disabled, true, 'Deshabilitat mentre genera PDF');
      await new Promise((r) => setTimeout(r, 150));
      assertEqual(savedName, 'cartons-quina.pdf', 'Descarrega amb nom cartons-quina.pdf');
      assertEqual(doc.getElementById('download-pdf').disabled, false, 'Torna a habilitar el botó en acabar');
      assertEqual(doc.getElementById('cartons-status').dataset.tone, 'success', 'Estat final de PDF exitós');
    } finally {
      win.jspdf.jsPDF.API.save = origSave;
    }
  });
})();
