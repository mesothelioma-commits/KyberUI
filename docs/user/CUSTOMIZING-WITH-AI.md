# Customizing KyberUI with an AI assistant

KyberUI was written entirely by AI coding assistants, and the easiest way to change it is the same way. You don't need to know how to program. You need a copy of the files, an AI coding assistant that can read and edit files on your computer, and a test world in Foundry.

## 1. Download your own copy

Pick one:

- **Without Git:** on the GitHub page, click **Code → Download ZIP**, then unzip it somewhere easy to find, such as `Documents/KyberUI`.
- **With Git:** `git clone https://github.com/mesothelioma-commits/KyberUI.git`. Git lets you undo changes later, which helps when an AI edit goes wrong.

The module itself is the `tfrs-kyber-alpha` folder:

| Folder | What's in it |
|---|---|
| `scripts/` | The JavaScript code. `main.mjs` is where the module starts. |
| `templates/` | The HTML (Handlebars) for the KyberUI window and dialogs. |
| `styles/` | The CSS that controls how it looks. |
| `module.json` | The module's name, version and file list, which Foundry reads. |

## 2. Open it in an AI coding assistant

Use an assistant that can work with a folder of files, not just a chat window. Examples include Claude Code, OpenAI Codex, GitHub Copilot in VS Code, and Cursor. Open the folder you unzipped, then describe the change you want in plain words.

Start every session with a short briefing like this one:

> This folder is KyberUI, a Foundry VTT 14 module for the Pathfinder 2e system (8.6.0). The module is in `tfrs-kyber-alpha/`. Read `README.md`, `tfrs-kyber-alpha/module.json` and `tfrs-kyber-alpha/scripts/main.mjs` first so you understand how it's put together. Keep the module ID `tfrs-kyber-alpha` and every setting and flag name exactly as they are, or existing worlds will lose their data. Explain your plan before changing anything.

Then ask for one change at a time. For example:

> I want the KyberUI window to use a gold accent color instead of the current one. Find where that color is set and change only that.

> Add a world setting that lets the GM turn off blade lighting for the whole world. Show me the files you'll change before you change them.

Tips:

- **Small requests work best.** One feature or fix per request is easier to test and to undo.
- **Ask it to explain** what it changed and why, and how you can check it in Foundry.
- **Tell it what you saw.** If something breaks, press F12 in Foundry, copy the red error text from the Console tab and paste it to the assistant.
- **Keep a backup** of the folder (or commit with Git) before each change.

## 3. Install your changed version

1. In your copy's `tfrs-kyber-alpha/module.json`, delete the `"manifest"` and `"download"` lines. Otherwise Foundry may "update" the module from GitHub and overwrite your changes. Change `"version"` too, for example to `0.4.0-mine.1`, so you can tell your build apart.
2. Stop Foundry.
3. Copy the whole `tfrs-kyber-alpha` folder into Foundry's `Data/modules` folder, replacing the old one. The folder must keep the name `tfrs-kyber-alpha`.
4. Start Foundry, open a **test world first** (or a copy of your real world), and press Ctrl+F5 to reload.

If anything goes wrong, put the original `tfrs-kyber-alpha` folder back, or reinstall from the manifest link in the latest GitHub release.

## Things to keep in mind

- **Back up your worlds.** AI-written code can have mistakes that only show up in play.
- **Check changes yourself in a test world** before using them in a real game.
- KyberUI is MIT licensed. You may change it, share it and publish your own version, as long as you keep the `LICENSE` file with it.
