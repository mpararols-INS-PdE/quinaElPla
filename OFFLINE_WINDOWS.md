# Ús offline a GitHub Pages i Windows

## 1) Continuar jugant si cau internet (GitHub Pages)

Aquest projecte ja incorpora:
- `manifest.webmanifest`
- `sw.js` (Service Worker)

Això permet que, després d'una primera càrrega amb connexió, la web continuï funcionant offline.

### Passos recomanats (Edge/Chrome)
1. Obre la web publicada a GitHub Pages amb internet.
2. Entra a `index.html` i `cartons.html` almenys un cop (per assegurar cache complet).
3. Instal·la l'app (opció "Instal·la aplicació").
4. Si durant la partida es perd la connexió, pots seguir jugant amb l'app/web oberta.

> Nota: quan es publiqui una versió nova, pot caldre recarregar una vegada amb internet.

---

## 2) Paquet portable per Windows (sense instal·lar res extra)

S'ha afegit una carpeta `portable/` amb:
- `start-portable-server.bat`
- `start-portable-server.ps1`

Això aixeca un servidor HTTP local al directori del projecte (necessari per Service Worker).

### Com usar-lo
1. Copia tota la carpeta del projecte a l'ordinador Windows (USB, zip, etc.).
2. Obre `portable/start-portable-server.bat` (doble clic).
3. S'obrirà un servidor a `http://localhost:8080/`.
4. Obre aquesta URL al navegador.

Per canviar port:
- `start-portable-server.bat 9090`

Per aturar:
- `Ctrl + C` a la finestra del terminal.

---

## 3) Recomanació operativa abans de la partida

1. Inicia el servidor i obre `http://localhost:8080/`.
2. Carrega una vegada `index.html` i `cartons.html`.
3. Importa el set de cartrons.
4. Comprova que l'estat del set surt com carregat (✔).

A partir d'aquí, si la connexió falla, la partida i validació de cartrons continuen disponibles.
