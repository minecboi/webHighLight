# KeyLight

**KeyLight** is a Manifest V3 Chrome extension that highlights the key words on any web page using a small, on-device neural network. Everything runs locally in your browser—no external APIs, servers, or data collection.

## Features

- **100% Offline & Private:** Runs inference directly in the browser using the bundled `model.json` (int8-quantized embeddings + MLP layers).
- **Adjustable Highlight Density:** Choose between **Light**, **Medium**, and **Heavy** highlight density from the extension popup; your preference is saved with `chrome.storage.local`.
- **One-Click Toggle:** Easily highlight key words on the active tab or remove all highlights.
- **Smart Content Filtering:** Skips navigation bars, footers, sidebars, forms, code blocks, scripts, and UI controls so only readable page content is highlighted.

## Project Structure

- `manifest.json` — Chrome Extension Manifest V3 configuration.
- `popup.html` / `popup.js` — Extension popup UI with toggle button, density slider, and highlight count status.
- `content.js` / `content.css` — Content script and styles that load `model.json`, tokenize sentences, run on-device inference, and highlight key words.
- `model.json` — Exported quantized neural network weights and configuration used at runtime.
- `model.pt` — PyTorch model checkpoint (for development/training; not required at runtime).

## Installation (Developer Mode)

1. Clone or download this repository:
   ```bash
   git clone https://github.com/minecboi/webHighlight.git
   ```
2. Open Google Chrome and go to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the cloned `webHighlight` / `poplight` folder.
5. Pin **KeyLight** from the Chrome toolbar and click its icon on any web page to highlight key words.

## Privacy

KeyLight processes page text entirely on your device. It uses the `storage` permission solely to remember your chosen highlight density setting. No browsing history or page content ever leaves your browser.
