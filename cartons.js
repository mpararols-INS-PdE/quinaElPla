(() => {
  const MAX_BLOCS = 150;
  const THEME_KEY = 'quina-theme';
  const TICKETS_CATALOG_KEY = 'quina-ticket-catalog-v1';
  const COL_RANGES = [
    [1, 9], [10, 19], [20, 29], [30, 39], [40, 49],
    [50, 59], [60, 69], [70, 79], [80, 90],
  ];
  const COL_TOTALS = [9, 10, 10, 10, 10, 10, 10, 10, 11];
  const ROW_SUBSETS = {
    1: [[0], [1], [2]],
    2: [[0, 1], [0, 2], [1, 2]],
    3: [[0, 1, 2]],
  };

  function initCartonsTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (err) {
      saved = null;
    }
    const pref = saved === 'light' || saved === 'dark' || saved === 'auto' ? saved : 'auto';
    const isLight = pref === 'light'
      || (pref === 'auto' && !(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));
    document.body?.classList.toggle('theme-light', isLight);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Ignora errors de SW (p. ex. en entorns de prova)
      });
    });
  }

  function range(min, max) {
    const out = [];
    for (let i = min; i <= max; i += 1) out.push(i);
    return out;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function distribucioCounts() {
    const tickets = 6;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const counts = Array.from({ length: tickets }, () => Array(9).fill(1));
      const remTicket = Array(tickets).fill(6); // 15 - 9
      const remCol = COL_TOTALS.map((t) => t - tickets);
      let remaining = remTicket.reduce((a, b) => a + b, 0);

      while (remaining > 0) {
        let progress = false;
        const colOrder = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
        for (const c of colOrder) {
          while (remCol[c] > 0) {
            const elig = [];
            for (let t = 0; t < tickets; t += 1) {
              if (remTicket[t] > 0 && counts[t][c] < 3) elig.push(t);
            }
            if (!elig.length) break;
            const pick = elig[Math.floor(Math.random() * elig.length)];
            counts[pick][c] += 1;
            remTicket[pick] -= 1;
            remCol[c] -= 1;
            remaining -= 1;
            progress = true;
          }
        }
        if (!progress) break;
      }

      if (remaining === 0 && counts.every((row) => row.reduce((a, b) => a + b, 0) === 15)) {
        return counts;
      }
    }
    throw new Error('No s\'ha pogut generar una distribució vàlida de columnes.');
  }

  // Assigna files exactes per a cada columna garantint 5 números per fila (sense duplicats)
  function assignaFilas(colCounts) {
    const colsOrder = [...Array(9).keys()].sort((a, b) => colCounts[b] - colCounts[a]);
    const layout = Array.from({ length: 9 }, () => []);
    const rowsCount = [0, 0, 0];

    function backtrack(step) {
      if (step === colsOrder.length) {
        return rowsCount[0] === 5 && rowsCount[1] === 5 && rowsCount[2] === 5;
      }

      const colsLeft = colsOrder.length - step;
      for (let r = 0; r < 3; r += 1) {
        if (rowsCount[r] > 5 || rowsCount[r] + colsLeft < 5) {
          return false;
        }
      }

      const col = colsOrder[step];
      const need = colCounts[col];
      const subsets = shuffle(ROW_SUBSETS[need] || []);

      for (const subset of subsets) {
        if (subset.some((r) => rowsCount[r] >= 5)) continue;
        subset.forEach((r) => { rowsCount[r] += 1; });
        layout[col] = subset;

        if (backtrack(step + 1)) return true;

        layout[col] = [];
        subset.forEach((r) => { rowsCount[r] -= 1; });
      }

      return false;
    }

    if (!backtrack(0)) {
      throw new Error('No s\'ha pogut assignar una graella vàlida de 3x9 amb 5 números per fila.');
    }

    return layout;
  }

  function fingerprintGrid(grid) {
    return grid
      .map((row) => row.map((v) => (v === null ? 0 : v)).join(','))
      .join(';');
  }

  function fingerprintNumbers(grid) {
    const nums = [];
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 9; c += 1) {
        const val = grid[r][c];
        if (val !== null) nums.push(val);
      }
    }
    nums.sort((a, b) => a - b);
    return nums.join(',');
  }

  function hashStringFNV1a(input) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0);
  }

  function ticketHashFromFingerprint(fingerprint) {
    const n = hashStringFNV1a(String(fingerprint));
    return `Q${n.toString(36).toUpperCase().padStart(7, '0')}`;
  }

  function ticketHashFromGrid(grid) {
    return ticketHashFromFingerprint(fingerprintNumbers(grid));
  }

  function getTicketNumbers(grid) {
    const nums = [];
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 9; c += 1) {
        const val = grid[r][c];
        if (val !== null) nums.push(val);
      }
    }
    nums.sort((a, b) => a - b);
    return nums;
  }

  function buildTicketsCatalog(blocsData) {
    const tickets = [];
    let order = 0;

    blocsData.forEach((pageTickets, pageIdx) => {
      pageTickets.forEach((grid, ticketIdx) => {
        const numbers = getTicketNumbers(grid);
        const fingerprint = numbers.join(',');
        tickets.push({
          ticketId: `F${pageIdx + 1}-C${ticketIdx + 1}`,
          page: pageIdx + 1,
          slot: ticketIdx + 1,
          order,
          fingerprint,
          hash: ticketHashFromFingerprint(fingerprint),
          numbers,
        });
        order += 1;
      });
    });

    return {
      version: 1,
      createdAt: new Date().toISOString(),
      pageCount: blocsData.length,
      ticketCount: tickets.length,
      tickets,
    };
  }

  function saveTicketsCatalog(catalog) {
    try {
      localStorage.setItem(TICKETS_CATALOG_KEY, JSON.stringify(catalog));
      return true;
    } catch (err) {
      return false;
    }
  }

  function downloadTicketsCatalog(catalog) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const fileName = `set-cartrons-quina-${stamp}.json`;
    const blob = new Blob([JSON.stringify(catalog, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function isValidTicket(grid) {
    if (!Array.isArray(grid) || grid.length !== 3) return false;
    let total = 0;
    const seen = new Set();

    for (let r = 0; r < 3; r += 1) {
      if (!Array.isArray(grid[r]) || grid[r].length !== 9) return false;
      let rowCount = 0;
      for (let c = 0; c < 9; c += 1) {
        const val = grid[r][c];
        if (val !== null) {
          const [min, max] = COL_RANGES[c];
          if (!Number.isInteger(val) || val < min || val > max || seen.has(val)) {
            return false;
          }
          seen.add(val);
          rowCount += 1;
          total += 1;
        }
      }
      if (rowCount !== 5) return false;
    }

    if (total !== 15) return false;

    for (let c = 0; c < 9; c += 1) {
      const colVals = [];
      for (let r = 0; r < 3; r += 1) {
        if (grid[r][c] !== null) colVals.push(grid[r][c]);
      }
      if (colVals.length < 1 || colVals.length > 3) return false;
      for (let i = 1; i < colVals.length; i += 1) {
        if (colVals[i] <= colVals[i - 1]) return false;
      }
    }

    return true;
  }

  function generateBlocTickets(existingFingerprints = new Set()) {
    let lastTickets = null;
    let lastFingerprints = [];

    for (let attempt = 0; attempt < 250; attempt += 1) {
      const counts = distribucioCounts();
      const colPools = COL_RANGES.map(([min, max]) => shuffle(range(min, max)));
      const tickets = [];
      const blocFingerprints = [];
      let hasDuplicate = false;

      for (let t = 0; t < 6; t += 1) {
        const layout = assignaFilas(counts[t]);
        const grid = Array.from({ length: 3 }, () => Array(9).fill(null));

        for (let c = 0; c < 9; c += 1) {
          const numCount = counts[t][c];
          const rows = layout[c].slice().sort((a, b) => a - b);
          const nums = [];
          for (let k = 0; k < numCount; k += 1) {
            nums.push(colPools[c].shift());
          }
          nums.sort((a, b) => a - b);
          rows.forEach((r, idx) => {
            grid[r][c] = nums[idx];
          });
        }

        const fp = fingerprintNumbers(grid);
        if (existingFingerprints.has(fp) || blocFingerprints.includes(fp)) {
          hasDuplicate = true;
          break;
        }

        blocFingerprints.push(fp);
        tickets.push(grid);
      }

      if (!hasDuplicate) {
        blocFingerprints.forEach((fp) => existingFingerprints.add(fp));
        return tickets;
      }

      lastTickets = tickets;
      lastFingerprints = blocFingerprints;
    }

    const generated = lastTickets ? lastTickets.length : 0;
    throw new Error(`No s'han pogut generar 6 cartrons únics per conjunt de 15 números. Generats: ${generated}/6.`);
  }

  async function loadIconDataUrl(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 64;
          canvas.height = img.naturalHeight || 64;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.globalAlpha = 0.6;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function buildVectorPdf(blocsData, { showIcons = true, onProgress = null } = {}) {
    const jsPDFLib = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!jsPDFLib) {
      throw new Error('Falta jsPDF per generar el document.');
    }

    const pdf = new jsPDFLib({ unit: 'mm', format: 'a4', orientation: 'landscape' });
    const iconDataUrl = showIcons ? await loadIconDataUrl('./img/icon.png') : null;

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const marginX = 12;
    const marginY = 12;
    const gapX = 12;
    const gapY = 10;
    const cardW = (pageW - 2 * marginX - gapX) / 2;
    const cardH = (pageH - 2 * marginY - 2 * gapY) / 3;
    const cellW = cardW / 9;
    const cellH = cardH / 3;
    const iconSize = Math.min(cellW, cellH) * 0.42;

    for (let p = 0; p < blocsData.length; p += 1) {
      if (p > 0) {
        pdf.addPage();
        await new Promise((res) => setTimeout(res, 0));
      }
      if (typeof onProgress === 'function') {
        onProgress(p + 1, blocsData.length);
      }

      const tickets = blocsData[p];
      tickets.forEach((grid, idx) => {
        const colIdx = idx % 2;
        const rowIdx = Math.floor(idx / 2);
        const cardX = marginX + colIdx * (cardW + gapX);
        const cardY = marginY + rowIdx * (cardH + gapY);
        const ticketHash = ticketHashFromGrid(grid);

        pdf.setFillColor(255, 255, 255);
        pdf.roundedRect(cardX, cardY, cardW, cardH, 2.2, 2.2, 'F');

        for (let r = 0; r < 3; r += 1) {
          for (let c = 0; c < 9; c += 1) {
            const cx = cardX + c * cellW;
            const cy = cardY + r * cellH;
            const val = grid[r][c];

            if (val === null) {
              if (showIcons && iconDataUrl) {
                pdf.addImage(
                  iconDataUrl,
                  'PNG',
                  cx + (cellW - iconSize) / 2,
                  cy + (cellH - iconSize) / 2,
                  iconSize,
                  iconSize
                );
              } else {
                pdf.setFillColor(232, 238, 245);
                pdf.rect(cx, cy, cellW, cellH, 'F');
              }
            }

            pdf.setDrawColor(217, 228, 236);
            pdf.setLineWidth(0.25);
            pdf.rect(cx, cy, cellW, cellH, 'S');

            if (val !== null) {
              pdf.setFont('helvetica', 'bold');
              pdf.setFontSize(18);
              pdf.setTextColor(31, 42, 54);
              pdf.text(String(val), cx + cellW / 2, cy + cellH / 2 + 2.2, { align: 'center' });
            }
          }
        }

        pdf.setDrawColor(184, 198, 211);
        pdf.setLineWidth(0.6);
        pdf.roundedRect(cardX, cardY, cardW, cardH, 2.2, 2.2, 'S');

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6);
        pdf.setTextColor(88, 104, 119);
        pdf.text(ticketHash, cardX + cardW - 1.8, cardY + cardH - 1.4, { align: 'right' });
      });
    }

    return pdf;
  }

  function clampBlocsCount(rawValue) {
    const parsed = Number.parseInt(String(rawValue), 10);
    if (!Number.isFinite(parsed) || parsed < 1) return { value: 1, clamped: true };
    if (parsed > MAX_BLOCS) return { value: MAX_BLOCS, clamped: true };
    return { value: parsed, clamped: false };
  }

  function initCartonsUI() {
    initCartonsTheme();
    registerServiceWorker();

    const btn = document.getElementById('genera');
    const input = document.getElementById('num-blocs');
    const container = document.getElementById('blocs');
    const showIcons = document.getElementById('show-icons');
    const pdfBtn = document.getElementById('download-pdf');
    const setBtn = document.getElementById('download-set');
    const statusEl = document.getElementById('cartons-status');

    if (!btn || !input || !container || !showIcons || !pdfBtn || !setBtn) {
      return;
    }

    let currentBlocs = [];

    function setStatus(message, tone = 'info') {
      if (!statusEl) return;
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    }

    function renderCartro(grid) {
      const cartro = document.createElement('div');
      cartro.className = 'cartro';
      const taula = document.createElement('div');
      taula.className = 'taula';
      const hashTag = document.createElement('span');
      hashTag.className = 'cartro-hash';
      hashTag.textContent = ticketHashFromGrid(grid);

      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 9; c += 1) {
          const cell = document.createElement('div');
          cell.className = 'cella';
          const val = grid[r][c];
          if (val === null) {
            if (showIcons.checked) {
              const img = document.createElement('img');
              img.src = './img/icon.png';
              img.alt = 'buit';
              cell.appendChild(img);
            } else {
              cell.classList.add('empty-no-icon');
            }
          } else {
            cell.textContent = String(val);
          }
          taula.appendChild(cell);
        }
      }

      cartro.appendChild(taula);
      cartro.appendChild(hashTag);
      return cartro;
    }

    function renderBlocsDom(blocsData) {
      container.innerHTML = '';
      blocsData.forEach((tickets) => {
        const fulla = document.createElement('div');
        fulla.className = 'fulla pdf-page';
        tickets.forEach((grid) => {
          fulla.appendChild(renderCartro(grid));
        });
        container.appendChild(fulla);
      });
    }

    function generateAndRender(count) {
      const existingFingerprints = new Set();
      currentBlocs = [];
      for (let i = 0; i < count; i += 1) {
        currentBlocs.push(generateBlocTickets(existingFingerprints));
      }

      const catalog = buildTicketsCatalog(currentBlocs);
      saveTicketsCatalog(catalog);

      renderBlocsDom(currentBlocs);
    }

    btn.addEventListener('click', () => {
      const { value, clamped } = clampBlocsCount(input.value);
      input.value = String(value);
      generateAndRender(value);
      if (clamped) {
        setStatus(`S'ha ajustat el nombre de fulls al límit permès (1-${MAX_BLOCS}).`, 'warn');
      } else {
        setStatus(`${value} ${value === 1 ? 'full generat' : 'fulls generats'} (${value * 6} cartrons).`, 'info');
      }
    });

    showIcons.addEventListener('change', () => {
      renderBlocsDom(currentBlocs);
    });

    pdfBtn.addEventListener('click', async () => {
      if (!currentBlocs.length) return;
      const defaultLabel = 'Descarrega PDF';
      btn.disabled = true;
      pdfBtn.disabled = true;
      showIcons.disabled = true;
      input.disabled = true;
      pdfBtn.textContent = 'Generant PDF...';
      setStatus(`Generant PDF vectorial (${currentBlocs.length} ${currentBlocs.length === 1 ? 'pàgina' : 'pàgines'})...`, 'info');

      try {
        const pdf = await buildVectorPdf(currentBlocs, {
          showIcons: showIcons.checked,
          onProgress: (page, total) => {
            pdfBtn.textContent = `Generant PDF (${page}/${total})...`;
          },
        });
        pdf.save('cartons-quina.pdf');
        setStatus('PDF generat correctament.', 'success');
      } catch (err) {
        console.error('PDF error', err);
        setStatus('Error en generar el PDF. Revisa la consola.', 'error');
      } finally {
        btn.disabled = false;
        pdfBtn.disabled = false;
        showIcons.disabled = false;
        input.disabled = false;
        pdfBtn.textContent = defaultLabel;
      }
    });

    setBtn.addEventListener('click', () => {
      if (!currentBlocs.length) return;
      const catalog = buildTicketsCatalog(currentBlocs);
      const saved = saveTicketsCatalog(catalog);
      downloadTicketsCatalog(catalog);
      setStatus(saved
        ? 'Set de cartrons descarregat i guardat al navegador.'
        : 'Set de cartrons descarregat. No s\'ha pogut guardar al navegador.', saved ? 'success' : 'warn');
    });

    generateAndRender(1);
    setStatus('1 full generat (6 cartrons).', 'info');
  }

  initCartonsUI();

  window.__quinaCartons = {
    MAX_BLOCS,
    COL_RANGES,
    COL_TOTALS,
    TICKETS_CATALOG_KEY,
    distribucioCounts,
    assignaFilas,
    fingerprintGrid,
    fingerprintNumbers,
    ticketHashFromFingerprint,
    ticketHashFromGrid,
    buildTicketsCatalog,
    isValidTicket,
    generateBlocTickets,
    clampBlocsCount,
    buildVectorPdf,
  };
})();
