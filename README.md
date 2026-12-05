# Symvolo

*σύμβολο — symbol.* **A versatile editor for mathematical notes, with LaTeX as its engine.** Write prose and formulas, draw block diagrams, flowcharts, Feynman diagrams, electrical circuits and quantum circuits, place every block freely on a cross-grid workspace, edit formulas visually or as LaTeX source, and export to Markdown, PDF or a compilable LaTeX project. Notes can also be brought in from photos of boards and pages, or drawn by hand. That recognition is in **beta**.

## Features

- **Welcome screen.** On opening, a translucent overlay over the live workspace, typeset in LaTeX style, shows the name, what Symvolo does and a **Start writing** button. Pressing it (or Enter) fades the overlay and the workspace is ready immediately. It can be shown again from the `?` menu.
- **Two ways to edit.** Formulas: edit them directly, like an equation editor (MathLive, with an on-screen math keyboard), or as LaTeX code. Text: type directly, with formulas inside it that you click to edit, or edit the Markdown + `$LaTeX$` source.
- **Diagrams, drawn graphically (`D`).** Three editors, no code needed; double-click a diagram on the workspace to edit it again.
  - **Block diagrams and flowcharts** (draw.io-style). Rectangles, rounded boxes, ellipses, decisions, input/output, preparation, databases and free text. Drag on the grid to draw a shape (it opens for typing straight away), resize from the corners, and connect shapes by dragging a selected shape's blue dots or with the Connector. Arrows stay attached when shapes move, turn right angles (or go straight), can point either way or both, be dashed, coloured and labelled. **Labels are text with LaTeX maths between `$ $`**, several lines allowed, and shapes grow to fit. Fills, borders, duplicate (`Ctrl D`), nudge with the arrow keys, front/back.
  - **Feynman diagrams.** Pick a line (fermion, antifermion, photon, gluon, W boson, scalar, charged scalar, ghost, plain) and drag from point to point; lines join at shared points. Curve a line by dragging its handle, add labels and momentum arrows, and give vertices a dot, blob, crossed dot or ring.
  - **Electrical circuits.** Resistor, capacitor, inductor, voltage and current source, battery, diode, LED, switch, lamp, ammeter, voltmeter, wires (they turn right angles for you), ground, junctions and terminals. Drag between crosses or drop from the list. Connected parts stretch along when you move one, and junction dots appear by themselves. American or European symbols.
  - **Circuit equations.** Press **Equations** in the circuit editor or in a circuit's side panel. Symvolo numbers the nodes (ground, or the minus side of the first source, is 0 V), writes Kirchhoff's current law per node or supernode, and solves the circuit exactly — no approximation, no server: modified nodal analysis with exact rational arithmetic in the browser (`js/circuit-eq.js`). Choose the **time domain** (with $C\,\frac{dv}{dt}$ and $\frac1L\int v\,dt$, plus the differential equation linking output and input), the **Laplace domain** (node voltages and $H(s)$), **phasors** ($j\omega$, written as real and imaginary parts) or **DC** (capacitors open, inductors shorted). Part labels become the symbols ($R_1$, $C$…); numeric labels such as `1\,\mathrm{k\Omega}` or `10 µF` are used as values; unlabelled parts get names. A circuit drawn with input and output terminals but no source is driven by its input terminal ($U_\text{in}$). **Add to workspace** writes the node and part names onto the circuit and places the equations beside it as formula blocks. Diodes and switches are left out (open), ammeters count as wires and voltmeters as open.
  - **Quantum circuits.** Drop gates (H, X, Y, Z, S, T, S†, T†, rotations, phase, custom and multi-qubit gates), controls, open controls, targets, swaps, measurements and barriers onto qubit wires. Controls connect to their column automatically; wires turn classical after a measurement.
  - **Quantum state and matrix.** Press **State & matrix** in the quantum editor or in a quantum circuit's side panel. Symvolo simulates the circuit exactly in the browser (`js/quantum-state.js`): amplitudes are kept in $\mathbb{Q}(\sqrt2, i)$, where every Clifford+T gate lives, so results read $\frac{1}{\sqrt2}(\ket{00}+\ket{11})$ and $e^{i\pi/4}$ rather than decimals; rotation angles such as $\theta$ stay symbolic and come back as $\cos\frac\theta2$, $\sin\frac\theta2$; an input labelled $\ket\psi$ becomes $\alpha\ket0+\beta\ket1$. You get the input state, the final state (split into unentangled qubits where possible, e.g. teleportation ends in $\ket{+}\otimes\ket{+}\otimes(\alpha\ket0+\beta\ket1)$), optionally the state after each step, measurement probabilities (using $|\alpha|^2+|\beta|^2=1$) and the circuit matrix for up to 4 qubits. Measurements are deferred to the end, which gives the same statistics. Wire labels $\ket0, \ket1, \ket+, \ket-, \ket{i}$ set the inputs; custom gates named U have no matrix and stop the simulation.
  - **Feynman amplitude.** Press **Amplitude** in the Feynman editor or in a Feynman diagram's side panel. Symvolo reads the drawing as a graph (`js/feynman-amp.js`): lines with a free end on the early side are incoming (time runs left to right, or bottom to top), momenta are routed by conservation with one loop momentum $\ell$ per loop, and every fermion line is followed against its arrow, so spinors come out as $\bar u(p_3)\cdots u(p_1)$ and $\bar v(p_2)\cdots u(p_1)$ in the right order. You get the process with momentum conservation, $i\mathcal M$ written straight from the Feynman rules, and a collected form with phases, couplings and denominators gathered and $g_{\mu\nu}$ and colour $\delta^{ab}$ contracted — e.g. $e^+e^-\to\mu^+\mu^-$ gives $\frac{ie^2}{(p_1+p_2)^2}[\bar v(p_2)\gamma^\mu u(p_1)][\bar u(p_3)\gamma_\mu v(p_4)]$. Rules follow Peskin & Schroeder in Feynman gauge: QED, QCD (quark–gluon, three- and four-gluon, ghost–gluon), $W$ couplings with $P_L$, Yukawa, scalar QED (including the seagull) and $\phi^3$/$\phi^4$; closed fermion loops become $-\mathrm{Tr}[\cdots]$ and ghost loops get $-1$. Label a free end with the particle ($e^-$, $\mu^+$, $q$, $\gamma$) to set names and masses; a label such as $p$ or $k'$ on a line is used as its momentum, and on a loop line it becomes the loop momentum. Optionally the routed momenta are written onto the diagram (arrows against the line where the momentum flows backwards — `reversed momentum` in TikZ-Feynman). Symmetry factors and relative signs between diagrams are left to you.
  - Every diagram exports as real LaTeX — plain **TikZ** (block diagrams), **TikZ-Feynman**, **CircuiTikZ** or **quantikz** — inside the LaTeX export, with the packages added to the preamble. The inspector and the editor's **LaTeX** button show the code to copy. In Markdown, diagrams become a `latex` code block. Each editor has examples to start from.
- **Derivation checker.** Select formula blocks (or one block with several lines) and press **Check derivation** in the side panel. Symvolo reads the lines in order — a block that starts with $=$, $\le$ or $\Rightarrow$ continues the block right above it, even across columns — and checks every step (`js/derive-check.js`). Chains $A = B = C$ and inequalities are tested by evaluating both sides at many random values in complex arithmetic, positive values first and then negative ones, so $\sqrt{x^2} = x$ and $\ln(ab) = \ln a + \ln b$ pass with a caveat rather than silently. Equation-solving steps ($x^2-5x+6=0 \to (x-2)(x-3)=0 \to x = 2$ or $x = 3$) are compared by their real solutions, so a lost root (dividing by $x$), an extraneous one (squaring) or a wrong sign is named, and $\Rightarrow$, $\Leftarrow$, $\iff$ are respected. Derivatives (including $f'$, $\frac{\partial}{\partial x}$, $\frac{dy}{dx}$), definite and indefinite integrals (the latter by differentiating, so $+C$ is fine), finite and infinite sums, products, limits, evaluation bars $\left[F\right]_a^b$, $\pm$, factorials, binomials and unknown functions $f, g$ are understood. Define names with $:=$ ($u := x^2$, $f(x) := \ldots$), add conditions such as $(x > 0)$ after a formula. Each failure comes with a concrete counterexample and, where it fits, a diagnosis: sign error, off by a constant, off by a factor. Results appear as ✓/⚠/✗ marks on the blocks until you edit them. It is numerical evidence, not a proof; matrices, systems of equations and \"$\cdots$\" are not checked yet.
- **Notation registry.** Press **N** (or workspace menu → **Notation…**) to keep a list of what each symbol means in this workspace: its meaning, kind (positive, integer, constant, vector …), units, and a value or definition. Hover any described symbol in any formula — blocks, inline maths, diagram labels — to see its meaning. Symvolo finds the symbols you use but haven't described, and suggests meanings from your own text (“where $v$ is the velocity”, “the mass $m$ (in kg)”) and from `:=` lines. Selecting a formula lists its symbols in the side panel. The **Macros** tab holds your own commands (`\vb{x}` → $\mathbf{x}$, `\E` → $\mathbb{E}$): they work in every formula, the formula editor and the derivation check, are defined with `\DeclareRobustCommand` in the LaTeX project and written out in Markdown, and commands used but not defined are offered for definition. Exports can start with a **List of symbols** (a checkbox in the PDF dialog and the Notation window). The derivation checker uses the registry: a symbol declared positive is only sampled positive (so $\sqrt{v^2} = v$ passes without a caveat and only positive solutions count), integers are sampled as whole numbers, and constants and definitions are substituted. The registry is saved with the workspace and covered by undo.
- **Cross-grid workspace.** Full-screen canvas of small crosses. Pan, zoom to the cursor, fit to screen, and snap blocks to the crosses (toggle with `G`).
- **Free layout.** Drag, resize, multi-select (marquee or `Shift`+click), line up left or top edges, space blocks evenly, layer order, lock, duplicate, nudge with the arrow keys. Each block has its own size, ink colour and background (none, card or highlight).
- **Workspaces.** Create, rename, duplicate, delete and switch between them. Choose a workspace colour from 7 presets or any custom colour; the interface turns dark on dark colours. Note lettering can be the LaTeX serif or a sans.
- **Save and export**
  - **Save workspace** (`.symvolo.json`): reopens with every position, size and colour. `Ctrl+S`.
  - **Markdown** (`.md`): text with `$…$` and `$$…$$`, in reading order.
  - **PDF, as on screen**: the workspace with its colours, cut into A4 pages.
  - **PDF, LaTeX document**: typeset as an article in Computer Modern, with a title, author, date, numbered sections and equations and a live page preview. Text is real, selectable and searchable; formulas and diagrams are vector graphics.
  - **LaTeX project** (`.zip`): `main.tex` with the same document as compilable LaTeX (`article`, `amsmath`, plus `tikz-feynman`, `circuitikz` or `quantikz` when the workspace has diagrams, and `graphicx` when it has photos), and a `figures/` folder with every photo as a JPEG or PNG, placed with `\includegraphics`. Upload the zip to Overleaf (**New Project → Upload Project**) or unzip it and run `pdflatex main.tex`. TikZ-Feynman prints a few harmless warnings under `pdflatex` because its automatic layout needs LuaLaTeX; Symvolo places every vertex itself, so it does not need it.
- **Photos → LaTeX (beta).** Drop, choose or paste photos of handwritten or printed notes, handouts, whiteboards or chalkboards (up to 5 at once). They become text and formula blocks laid out like the original. An **offline pipeline** reads them in the browser: it finds the lines, reads the text, tells formulas from prose and turns the formulas into LaTeX. Anything doubtful is outlined in orange. Select a block to see the part of the photo it came from, right above its editor, and switch a block between text and formula with one click if it was classified wrongly. You can keep the photo next to the notes.
- **Handwriting → LaTeX (beta), on your device.** Draw a symbol or an equation with a mouse, pen or finger (`P`). A small neural network (CoMER, 7 MB) reads it **in the browser, offline**, while you draw. No image leaves your machine. You get a live preview and editable LaTeX, then add it to the workspace. From the inspector you can also draw a replacement for a formula, or draw a formula into the middle of a sentence. Claude can be switched on as a more accurate engine (with up to three alternative readings).
- Undo/redo, autosave in the browser, paste an image anywhere to convert it, and a keyboard shortcut for nearly everything (`?` button in the app).

> **About the LaTeX PDF.** It is typeset in the browser with KaTeX and written by `js/pdftext.js` as a real PDF: every word is selectable, searchable text in the embedded Computer Modern fonts (KaTeX's fonts, with CMU Serif for accented letters, Greek and Cyrillic), fraction bars, root signs and diagrams are vector graphics, and only photos are images. A two-page document is typically under 100 KB. It is laid out by the browser rather than by a TeX engine, so line breaking and spacing are KaTeX's, not pdflatex's. For a true pdflatex document, export the LaTeX project and compile it.

## How recognition works (beta)

### Drawn formulas: on-device by default

The drawing pad uses [ink-on](https://github.com/kimseungdae/ink-on), an INT8 ONNX export of the CoMER model (ECCV 2022), trained on the CROHME handwritten-math dataset. It runs in the browser through ONNX Runtime Web (WebAssembly).

- **Private and offline.** The model files ship in `vendor/` and are served by your own deployment. No external service is called. After the first load the browser caches them (IndexedDB), so it works without a connection.
- **Fast.** About 0.2–0.3 s per formula on a laptop. On Vercel the `COOP`/`COEP` headers in `vercel.json` enable multithreaded WebAssembly; elsewhere it runs single-threaded.
- **First use downloads about 20 MB**: the 12 MB WebAssembly runtime and the 7.5 MB model.
- **Accuracy is limited, so check the result.** On clean, deliberate writing it does well (9–10 of 10 simple formulas in our tests). On messy real handwriting it does much worse: ink-on reports 36% exactly right and 53% within one symbol on the CROHME 2014 test set. Every result is editable in the pad and later on the workspace.
- **Symbols it knows (about 110):** digits, Latin letters, `+ - = < > ( ) [ ] \{ \}`, `\frac \sqrt ^ _`, `\sum \int \lim \log \sin \cos \tan`, `\alpha \beta \gamma \theta \lambda \mu \pi \sigma \phi \Delta \Pi`, `\infty \pm \times \div \cdot \leq \geq \neq \rightarrow \in \forall \exists`, `\ldots \cdots \prime`. Symbols outside this set (for example `\partial`, `\nabla`, most capital Greek letters) can't be recognised on-device.

### Photos of notes and boards: on-device pipeline by default

`vendor/ocr/pagereader.js` reads a photo in six steps, all in the browser:

1. **Clean.** Find the board in the photo and ignore the room and people around it. Decide light-on-dark region by region (a chalkboard in a bright lecture hall), flip chalk to dark-on-light, divide out uneven lighting and glare, and boost faint or half-erased chalk with local contrast.
2. **Find lines.** PaddleOCR PP-OCRv5 text detection (DBNet). Lines glued together by tall brackets are split, divider strokes are dropped, word boxes on a line are joined, and columns stay apart. Columns are then read left to right.
3. **Read lines.** PP-OCRv6 small recognition (CTC), noticeably better on handwriting than v5, limited to Latin, Greek, digits and maths symbols. Each line is read from two views and the more confident reading wins. Recognition which gives characters with their positions and confidences. It handles umlauts and accents, so German or French notes work.
4. **Text or maths?** Rules on each token: real words (≥3 letters, or common short words in English, German, French and Spanish) versus symbols, operators, digits and function names. A line becomes text, a formula, or text with inline `$…$` maths. Stacked pieces (numerator / bar / denominator) are merged.
5. **Formulas → LaTeX.** Each formula region is read twice, from the cleaned image and from a lightly corrected one, and the reading the model is more confident about wins. The reader is **[Texo](https://github.com/alephpi/Texo)**, a 20M-parameter formula recogniser trained on printed and handwritten maths. It knows the full LaTeX vocabulary of lecture notes (`\vec`, `\hat`, `\hbar`, `\delta`, `\varepsilon`, `\equiv`, `\partial`, `\nabla`, `\dim`, `\ker`, arrays…). Font-style noise is removed and spelled-out function names become operators. The text reading acts as a check: if Texo's answer is much shorter than what was seen, the LaTeX is built from the text reading instead and the block is flagged. If Texo can't load, CoMER (the drawing-pad model) is used.
6. **Layout.** Headings (larger writing), paragraphs and multi-line derivations (aligned at `=`), with positions taken from the photo.

**How good is it?**
- **Neat, print-style writing:** most text and formulas come out right. Examples read exactly in our tests: $T(av+w)=aT(v)+T(w)$, $\dim V=\dim\ker T+\dim\operatorname{im}T$, $e^{x}=1+x+\frac{x^{2}}{2}$ and $xe^{x}=xe^{x}-e^{x}+C$, plus mixed lines like "Konvergenz für $|x|<R$".
- **Real lecture-hall photos:** layout, columns and positions are right, but individual symbols often aren't (a P read as T or 7). On one test photo of a physics board, the character error rate for formulas was about 45%. Handwritten text lines are the weakest part. Everything uncertain is outlined in orange, and the photo crop shown with each block makes fixing quick.
- **Speed and download:** 5–15 s per photo. The first use downloads about 105 MB (OCR 26 MB, Texo 61 MB, runtime 12 MB, CoMER 7.5 MB), cached afterwards.

**Claude for photos is switched off for now.** The code path is still there. Set `PHOTO_CLAUDE = true` in `index.html` to bring back the "Read with: On device | Claude" choice. Claude reads messy boards far better when enabled:

| Where Symvolo runs | Who reads with "Claude" | Setup |
|---|---|---|
| Inside Claude (claude.ai artifact) | Claude on the viewer's own account. They are asked once for permission. | None |
| Your own deployment (Vercel) | The `api/recognize` function, with your Anthropic API key | Set `ANTHROPIC_API_KEY` |
| Anywhere else | Not available. On-device reading still works. | — |

**Gear button (bottom left) → Recognition settings:** *Drawn formulas* can be **On device** (default) or **Claude**. Photos are always read on the device. With drawings on device too, Symvolo never contacts any external service. For a deployment that can never call Claude, simply don't set `ANTHROPIC_API_KEY`.

The Claude prompts live in **`prompts.js`**, shared by the browser and the server, so both paths read notes the same way.

## Deploy to Vercel

1. Push this folder to a GitHub repository, and set `SOURCE_URL` near the top of the script in `index.html` to its URL (the AGPL source-code link; see *License*).
2. In Vercel, **Add New → Project**, import the repository. Framework preset: **Other**. There is no build step and no output directory to set.
3. Under **Settings → Environment Variables**, add:

   | Variable | Required | What it does |
   |---|---|---|
   | `ANTHROPIC_API_KEY` | yes | Your key from console.anthropic.com |
   | `ACCESS_CODE` | recommended | A shared password. When set, the app asks for it before calling Claude, so strangers who find the URL can't spend your credit. |
   | `ANTHROPIC_MODEL` | no | Model for "Standard" reading (default `claude-sonnet-5-5`) |
   | `ANTHROPIC_MODEL_CAREFUL` | no | Model for "Careful" reading (default `claude-opus-5-5`) |

4. Deploy. Check `https://<your-app>.vercel.app/api/health`: it should return `{"ok":true,…}`.

Or from the command line:

```bash
npm i -g vercel
vercel                      # first deploy, links the project
vercel env add ANTHROPIC_API_KEY
vercel env add ACCESS_CODE
vercel --prod
```

`vercel.json` gives the recognition function up to 120 s (large board photos on the careful model can take a while), caches the bundled libraries and models for a year, and sets `Cross-Origin-Opener-Policy: same-origin` with `Cross-Origin-Embedder-Policy: credentialless`. These two make the page cross-origin isolated, so the on-device recognizer can use several CPU threads. Safari ignores `credentialless` and simply runs single-threaded.

## Run locally

```bash
cp .env.example .env.local   # add your key
npx vercel dev               # app + API on http://localhost:3000
```

Without a key, `npx serve .` (or any static server) runs the whole app, including on-device handwriting and photo reading. Only the Claude options are unavailable. Open it through a server, not as `file://`, because the app loads ES modules and WebAssembly.

## Project structure

```
index.html          the whole app (UI, canvas, editor, exports)
js/diagrams.js      Feynman, circuit and quantum-circuit editors, SVG rendering and TikZ export
js/quantum-state.js exact quantum-circuit simulation (states, probabilities, matrices)
js/feynman-amp.js   Feynman diagram → amplitude (momentum routing, Feynman rules)
js/derive-check.js  derivation checker: LaTeX parser, complex evaluator, identity and equation-step tests
js/notation.js      notation registry: symbol scanner, hover tags, meaning suggestions, macro expansion
js/circuit-eq.js    symbolic nodal analysis of drawn circuits (equations, node voltages, transfer functions)
js/pdftext.js       writes the LaTeX-style pages as a PDF with real text, vector maths and diagrams
vendor/pdf/         KaTeX and CMU Serif TrueType fonts for the PDF, their coverage table, svg2pdf.js
prompts.js          prompts for photo import and handwriting, shared by browser and server
api/recognize.js    POST: images → Claude → streamed text (Vercel function)
api/health.js       GET: is recognition configured? is an access code required?
vendor/             self-hosted libraries and fonts (see vendor/NOTICE.md)
  ort/              ONNX Runtime Web, WebAssembly build
  inkon/            ink-on recognition engine (two small patches, listed in NOTICE.md)
  models/comer/     CoMER encoder/decoder (INT8 ONNX) + vocabulary
  models/ppocr/     PP-OCRv5 mobile text detection, PP-OCRv6 small recognition (2 parts) + dictionary
  models/texo/      Texo formula recogniser (INT8 ONNX, encoder in 4 parts) + tokenizer
  ocr/pagereader.5.js  offline photo → blocks pipeline
  ocr/texo.2.js        Texo preprocessing + decoding
                       (version numbers in the file names, so browsers never run a cached older copy)
vercel.json         function limits and headers
.env.example        environment variables
```

### API

`POST /api/recognize`, JSON body:

```json
{ "task": "import" | "handwriting",
  "images": [{ "media_type": "image/jpeg", "data": "<base64>" }],
  "hint": "optional, import only",
  "tier": "default" | "complex" }
```

Send the `x-access-code` header if `ACCESS_CODE` is set. The response streams plain text:
- **import:** one JSON block per line, `{"kind":"text"|"math","content":…,"x","y","w","img","unsure"?,"note"?}`
- **handwriting:** `{"latex": "...", "alternatives": [...]}`

Errors come back as JSON `{ "error": code }`: `not_configured`, `bad_code`, `bad_request`, `image_rejected`, `rate_limited`, `too_large` or `upstream_error`.

The browser shrinks images to at most 1568 px on the long edge before sending them, which keeps requests under Vercel's 4.5 MB body limit.

## File format

`.symvolo.json`:

```json
{
  "format": "symvolo-workspace",
  "version": 1,
  "saved": "2026-11-19T22:00:00.000Z",
  "workspace": {
    "id": "…", "name": "Fourier series", "bg": "#f6f6f3", "font": "serif",
    "view": { "x": 0, "y": 0, "z": 1 },
    "blocks": [
      { "id": "…", "kind": "math", "x": 180, "y": 276, "content": "f(x)=…",
        "size": 1, "ink": null, "fill": "none", "z": 3, "locked": false },
      { "id": "…", "kind": "text", "x": 156, "y": 180, "w": 480, "content": "A $2\\pi$-periodic …",
        "align": "left", "size": 1, "ink": "#4a6cf7", "fill": "card", "z": 2 },
      { "id": "…", "kind": "image", "x": 0, "y": 0, "w": 420, "src": "data:image/jpeg;base64,…", "op": 1, "z": 0 },
      { "id": "…", "kind": "diagram", "x": 600, "y": 120, "size": 1.25,
        "dia": { "type": "feynman",
                 "v": [{ "id": "a", "x": 0, "y": 0, "style": "none", "label": "e^-", "lpos": "auto" }, …],
                 "e": [{ "id": "…", "a": "a", "b": "c", "t": "fermion", "bend": 0, "label": "", "side": 1, "mom": "" }, …] } }
    ]
  }
}
```

The optional `workspace.notation` holds the registry: `syms` (`{ id, sym, meaning, kind, units, value }`, symbols in LaTeX), `macros` (`{ id, name, n, body }`), `ignore` (symbol keys that need no description), `dismissed` (rejected suggestions), and the `tips` / `underline` switches. Diagram coordinates are in grid units (one cross = one unit). Feynman lines may also carry `momRev` (momentum arrow against the line), `momSide` (±1, which side the momentum goes) and `momAuto` (momentum written by **Amplitude**, replaced when it runs again). Circuits store `el` (two-terminal parts with ends `a`, `b`) and `pt` (ground, junction, terminal); quantum circuits store `n` qubits, `inL`/`outL` labels, gates `g` with row `r` and column `c`, and barrier columns `bar`.

Files saved by the earlier prototype (`.crux.json`) open too.

## Keyboard

| Key | Action |
|---|---|
| Double-click | new text block / edit a block |
| `T` / `M` | text / formula tool |
| `P` | handwrite a formula |
| `D` | draw a diagram (Feynman, circuit, quantum) |
| In a diagram editor | `V` select, `E`/`X` eraser, number or letter keys pick a part (shown in the list), `Delete` removes, `Ctrl Z` undo, `Ctrl Enter` save, right-click erases |
| `I` | import photos |
| `Space`+drag, two-finger scroll | pan |
| `Ctrl`+wheel, pinch | zoom |
| `Shift`+click, drag on empty space | multi-select |
| Arrow keys (`Shift` = bigger steps) | nudge |
| `Ctrl D` / `Delete` | duplicate / delete |
| `Ctrl Z` / `Ctrl Shift Z` | undo / redo |
| `Ctrl S` | save workspace file |
| `G` | snap to crosses on/off |
| `1` / `0` | fit to screen / 100 % |
| In the drawing pad: `Enter`, `Ctrl Z` | recognise now / add, undo stroke |

## Privacy

Workspaces are kept in your browser (localStorage) and in the files you save. Drawn formulas and photos are read on your device by default and never leave it. Images go to Claude only if you choose Claude (in the import dialog, the drawing pad or the gear menu) and press **Convert** or **Recognize**. Only the images and the optional hint are sent. On your own deployment, they pass through your Vercel function to the Anthropic API under your key. Nothing is stored on the server.

## Third-party code

All bundled in `vendor/`. Details and patch notes are in [`vendor/NOTICE.md`](vendor/NOTICE.md).
- [KaTeX](https://katex.org) 0.16.22 (MIT): rendering, plus the Computer Modern–style fonts
- [MathLive](https://cortexjs.io/mathlive/) 0.111.1 (MIT): direct formula editing
- [html2canvas](https://html2canvas.hertzen.com) 1.4.1 and [jsPDF](https://github.com/parallax/jsPDF) 2.5.2 (MIT): PDF export
- [svg2pdf.js](https://github.com/yWorks/svg2pdf.js) 2.2.4 (MIT): vector SVG in the LaTeX PDF
- [CMU Serif](https://www.ctan.org/pkg/cm-unicode) (Computer Modern Unicode, SIL OFL), subset to Latin, Greek and Cyrillic: accented and non-Latin text in the LaTeX PDF and its preview
- [ONNX Runtime Web](https://onnxruntime.ai) 1.24.3 (MIT): runs the recognition model
- [ink-on](https://github.com/kimseungdae/ink-on) 0.1.0 and its CoMER model (Apache-2.0): on-device handwriting recognition
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) PP-OCRv5 mobile models (Apache-2.0): on-device text detection and recognition
- [Texo](https://github.com/alephpi/Texo) by Sicheng Mao (AGPL-3.0): on-device formula recognition for photos
- Geist and Geist Mono (SIL OFL), loaded from Google Fonts

## License

Symvolo is free software under the **GNU Affero General Public License v3.0** ([`LICENSE`](LICENSE)). It has to be, because it includes the AGPL-3.0 Texo model.

What that means in practice:
- You may use, modify and deploy Symvolo freely.
- If you run a modified version for other people (for example on Vercel), you must offer them its source code under the same licence. The app has a **Source code** link in its help menu (`?` button). Set `SOURCE_URL` at the top of the script in `index.html` to your repository.
- The bundled libraries and models keep their own licences (MIT / Apache-2.0); see [`vendor/NOTICE.md`](vendor/NOTICE.md).
