# KeyLight

**KeyLight** is a Manifest V3 Chrome extension that highlights the key words on any web page using a small, on-device neural network. Everything runs locally in your browser—no external APIs, servers, or data collection.

## Screenshots

![KeyLight highlighting key words on the Wikipedia "Chess" article](screenshots/demo-chess.png)

*KeyLight highlighting key words on the Wikipedia "Chess" article (Medium density).*

<img src="screenshots/popup.png" alt="KeyLight popup with highlight toggle and density slider" width="280">

*The popup: toggle highlights on/off and choose Light, Medium, or Heavy density.*

## Features

- **100% Offline & Private:** Runs inference directly in the browser using the bundled `model.json` (int8-quantized embeddings + MLP layers).
- **Adjustable Highlight Density:** Choose between **Light**, **Medium**, and **Heavy** highlight density from the extension popup; your preference is saved with `chrome.storage.local`.
- **One-Click Toggle:** Easily highlight key words on the active tab or remove all highlights.
- **Smart Content Filtering:** Skips navigation bars, footers, sidebars, forms, code blocks, scripts, and UI controls so only readable page content is highlighted.
- **Keyboard Shortcut:** Press `Alt+H` on any page to toggle highlights without opening the popup.

## Who It's For

- **Students & researchers** — skim long articles, readings, and papers faster.
- **Readers who struggle with dense text** — highlighted key words act as visual anchors that make long paragraphs easier to follow.
- **Privacy-minded users** — no AI API, no account, no data collection. The model runs entirely on your device.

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

## Roadmap

- [ ] Add extension icons (16, 48, 128 px)
- [ ] Switch from `<all_urls>` to `activeTab` and inject the script only when the user clicks
- [ ] Stop exposing `model.json` to every website (prevents sites from detecting the extension)
- [ ] Better highlight contrast on dark-mode websites
- [ ] Smarter sentence splitting (handle abbreviations like "e.g.", "Dr.", "U.S.")
- [ ] Custom highlight colours
- [ ] Customisable keyboard shortcut
- [ ] Publish on the Chrome Web Store

## Contributing

Bug reports, feature ideas, and pull requests are welcome! Please open an [issue](https://github.com/minecboi/webHighlight/issues) to share feedback or report pages where the highlights look wrong. That feedback directly helps improve the model.

If you find KeyLight useful, consider giving the repo a ⭐. It helps other people discover it.
