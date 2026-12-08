# OnlyType

Book-quality typography and easier style management for ONLYOFFICE Desktop Editors.

[Português](README.pt-BR.md) · Website: coming soon

## What it is

An open-source plugin and engine layer for the official ONLYOFFICE Desktop Editors on macOS. It adds:

- **Typography:** balanced headings, whole-paragraph line breaking, fewer rivers of white space, subtle letter-width adjustment, optical margin alignment, last-line control, hyphenation and OpenType features.
- **Styles:** a side panel to search, group and apply styles, and one editor for paragraph, character, list and table styles, with preview.
- **Document tools:** table styles, footnote and endnote settings, a drawing grid and local `.dotx` templates on the start screen.
- **AI agents:** an MCP server that lets Claude, Codex or another MCP client read and edit the open document. Notes, fields and links stay protected, and every write reports whether the original file was saved.

## Why it exists

I am a lawyer, not a programmer. I like typography, page layout and well-made documents. The editors I tried were too simple, paid, full of telemetry, or as complex as InDesign and Affinity. ONLYOFFICE is a solid open-source engine, so I built on top of it.

The code was written with the help of AI agents (Claude and Codex). The commit history shows it. I am opening the project so people who know more about code can review it and make it better.

## Why it is not in the plugin store

Part of the project is a regular plugin. The other part changes the editor engine, and that part makes the typography features possible. The ONLYOFFICE plugin store only accepts plugins that leave the engine alone, so the project ships its own installer.

## Requirements

- macOS on Apple Silicon
- ONLYOFFICE Desktop Editors 10.0.0

## Install

From a package: download it from the Releases page (not published yet) and open it. It applies the layer on top of the installed Desktop Editors. Opening another package over an installed layer replaces it in one step, rebuilt from the saved original app; if anything fails, the previous layer comes back. This works with packages built from version 0.2.0 on, including one older than the installed layer. Packages built before that (such as 0.1.0) still require `onlyoffice-camada restaurar` first.

```sh
onlyoffice-camada status      # what is installed
onlyoffice-camada verificar   # check the layer files
onlyoffice-camada restaurar   # go back to the original app
```

From source:

```sh
npm ci --prefix extensions/style-editor/ui
npm run build:styles                    # style panel and editor
node packaging/macos/desktop/build.mjs  # installer package for the layer
npm test
```

The layer manifest and installer live in `desktop/`. Engine patches and plugin code live in `extensions/`.

## Project layout

| Path | What it holds |
| --- | --- |
| `extensions/style-editor/` | Style panel and style editor (React) |
| `extensions/paragraph-composer/` | Whole-paragraph line breaking |
| `extensions/font-features/` | Optical margins, line balancing, OpenType |
| `extensions/notes/`, `extensions/grid/`, `extensions/hyphenation/` | Notes, drawing grid, hyphenation |
| `desktop/` | Layer for Desktop Editors, templates, MCP server |
| `docs/integracao-arquivos.md` | Technical decision log (Portuguese) |

Some folders (`server/`, `onlyoffice.command`, `image.txt`) belong to the earlier version that ran ONLYOFFICE Docs in Colima. A cleaned-up optional local server is planned.

## Contributing

Issues and pull requests are welcome, from a test report to a fix. Keep pull requests small: describe the problem, the change and how to check it. Run `npm test` before opening one.

## License

GNU Affero General Public License v3.0, the same license as ONLYOFFICE, because part of this project changes the ONLYOFFICE engine. See [LICENSE](LICENSE). Bundled fonts keep their own licenses (SIL Open Font License, next to each font).

ONLYOFFICE is a trademark of Ascensio System SIA. This project is independent and not affiliated with Ascensio System SIA.
