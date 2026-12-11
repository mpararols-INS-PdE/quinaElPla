# TODO — Propostes de millora

> **Estat general:** Apartats 1 i 2 implementats i verificats amb proves automatitzades (`tests/run_tests.py`), excepte la còpia local/SRI de Tesseract (requereix descàrrega amb connexió a internet). Apartat 3 pendent de validar.
> **Branca de referència de l'auditoria:** `feature-webcamOCR` (`d0a1ae8`).

---

## 1. Errors i punts crítics (Prioritat alta)

- [x] **Evitar condició de cursa (*race condition*) a l'animació del sorteig** (`app.js`: `drawNumber`, `playDrawAnimation`, `clearDrawAnimationTimer`, `stopDrawAnimation`)
  - Comprova la cancel·lació de l'animació (`runId` i `activeDrawToken`) abans de seleccionar i marcar cap número.

- [x] **Persistir l'estat de la partida en curs** (`app.js`, `index.html`)
  - Desa els números trets a `localStorage` (`quina-drawn-numbers`), els restaura en iniciar, neteja en reiniciar i obre `cartons.html` en una pestanya nova (`target="_blank" rel="noopener noreferrer"`).

- [x] **Optimitzar rendiment i precisió del mode Webcam + OCR** (`app.js`, `styles.css`)
  - **Worker persistent:** Reutilitza un únic `Tesseract.createWorker('eng')` amb estratègia progressiva (sortida ràpida a les 2 primeres variants si `confidence >= 85`).
  - **Evitar doble comptatge de candidats:** `extractCandidatesFromResult` usa `data.words` sense duplicar amb `data.text` (només fa *fallback* si `words` no retorna candidats), i `extractBoundedNumbers` només accepta tokens d'1–2 dígits (1–90) deduplicats.
  - **Alinear el ROI real amb el cercle guia:** `computeCoverCropRect` i `createCenterRoiCanvas` retallen un quadrat centrat coherent amb `object-fit: cover` i generen un canvas quadrat `320×320`.

- [x] **Corregir el *fallback* del generador de cartrons** (`cartons.js`, `cartons.html`: `assignaFilas`)
  - Substituït per *backtracking* exacte que garanteix sempre 5 números per fila i 15 per cartró, sense files repetides dins d'una columna.

- [x] **Corregir el desbordament horitzontal del tauler en mòbil** (`styles.css`: `.grid`)
  - Canviat a `repeat(10, minmax(0, 1fr))` i ajustat sota `@media (max-width: 640px)`.

---

## 2. Millores tècniques, rendiment i manteniment (Prioritat mitjana)

- [x] **Eliminar llibreries redundants a `cartons.html`** (`cartons.html`, `libs/`)
  - Eliminades `libs/html2pdf.bundle.min.js` i `libs/html2canvas.min.js`; `cartons.html` utilitza només `libs/jspdf.umd.min.js` + `cartons.js`.

- [ ] **Assegurar el funcionament *offline* de Tesseract.js** (`index.html`, `libs/`)
  - [x] Afegits `crossorigin="anonymous"` i `referrerpolicy="no-referrer"` al `<script>` del CDN i missatge clar d'error quan no hi ha connexió o `Tesseract` no està disponible (`app.js`).
  - [ ] Pendent (requereix xarxa per descarregar i verificar hash): fixar versió + `integrity` (SRI) o allotjar `tesseract.min.js` i `eng.traineddata` dins `libs/`.

- [x] **Millorar la generació i UX del PDF a `cartons.html`** (`cartons.html`, `cartons.js`)
  - Afegit límit `1-100` (`clampBlocsCount`), bloqueig dels controls durant l'exportació, progrés per pàgina i generació vectorial directa amb `jsPDF` (`buildVectorPdf`).

- [x] **Millorar contrast en tema clar i accessibilitat (a11y)** (`styles.css`, `index.html`, `app.js`)
  - Variables `--status-success`, `--status-warn` i `--status-error` amb contrast WCAG AA en tema clar i fosc.
  - Afegit `aria-live="polite"` a `#current-number`, `#ocr-status` i `#cartons-status`, retorn de focus a `#menu-toggle` amb `Esc`, avís si es prem `Space` sense càmera activa i `'Fi'` quan es reintenta amb 0 restants.

- [x] **Neteja de codi, estil i ortografia** (`index.html`, `app.js`, `styles.css`, `cartons.html`, `cartons.js`)
  - Eliminat CSS mort, reanomenat `getStoredValue`/`setStoredValue`, tema per defecte `'auto'`, etiqueta `#last-number-label` informativa, tema compartit a `cartons.html`, comentari d'encoding arreglat i accents en català unificats.

---

## 3. Propostes de noves funcionalitats (Pendents de validar)

- [ ] **Marcatge manual al tauler i botó "Desfer últim número"** (`index.html`, `app.js`, `styles.css`)
  - Permetre clicar qualsevol cel·la de `#board` per marcar/desmarcar números manualment (útil amb bombo físic o correccions) i afegir una acció ràpida per desfer l'últim número extret.

- [ ] **Historial visible dels últims números trets** (`index.html`, `app.js`, `styles.css`)
  - Mostrar els últims 3–5 números trets en ordre cronològic sota o sobre el marcador principal.

- [ ] **Identificador de cartró i verificador de Línia / Quina** (`cartons.html`, `app.js`, `index.html`)
  - Afegir un codi únic o número de sèrie visible a cada cartró imprès i una opció a la pantalla principal per validar ràpidament si un cartró té línia o quina.

- [ ] **Mode projecció i àudio/veu opcional** (`index.html`, `app.js`, `styles.css`)
  - Mode pantalla completa / projecció que maximitzi el marcador i el tauler.
  - Opció activable per cantar el número amb `window.speechSynthesis` o reproduir un so suau en revelar-lo.

- [ ] **Personalització de la imatge dels buits als cartrons** (`cartons.html`)
  - Permetre triar o pujar una imatge personalitzada per a les cel·les buides (a més de `img/icon.png` o buit llis).
