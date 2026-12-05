# KyberUI settings and stored data

Everything KyberUI saves, who can change it, and what happens if you roll back to an older KyberUI. Internal module ID: `tfrs-kyber-alpha` (all keys below live under it). Current as of RC58.

## World settings (GM only; every client can read them)

| Key | Type | Written by | Holds |
|---|---|---|---|
| `enabled` | Boolean, default on | Weapons & Lighting → Global Kyber Settings | Kyber combat training on/off for every enabled character. |
| `globalAdjustment` | Number −10…+10 | Global Kyber Settings | Flat bonus/penalty added to every Kyber attack roll. |
| `forcePointStages` | Array | Force setup → Force Point progression | Maximum FP by character level. |
| `forcePowerSlots` | Array | Force setup → Force Power slots | Which PF2e spell or feat backs each Force Power, its type and FP cost. |
| `ancestryLanguageNames` | JSON string | Names tab | `mode` (pathfinder / both / starwars), `ancestries`, `languages`, `skills` (display names), `icons` (RC55, ancestry icon paths), `descriptions` (RC56, sanitized HTML), `revision`. |
| `itemRenames` (RC57) | Object | Names → Item names | `revision` and `entries`: source item UUID → `{name, originalName, type, source}`. |
| `attunementCatalog` (RC58) | Object | Attunement → catalog | `revision` and `entries`: `{id, name, type, sourceUuid, sourceName, img, apCost, level, levelOverride, fpCost}`. |
| `attunementLedger` (RC58) | Object | GM only: AP changes and purchases (players' purchases are completed by the GM's client) | `revision` and `actors`: actor ID → `{granted, log[], purchases[]}`. Balance = granted − AP of purchases. |
| `bladeLightingDefaults` | Object | Manage Blade Lighting | Default blade light distances and colors (feet). |
| `bladeLightingQaAutomation` | Boolean | Manage Blade Lighting | Whether blade lights follow token movement. |
| `conduitBindings` | Object | Handwraps conduit tools | GM-confirmed Handwraps conduit bindings. |

## Per-user setting

| Key | Holds |
|---|---|

## Character (actor) flags

| Flag | Written by | Holds |
|---|---|---|
| `kyberEnabled` (RC55) | GM, **Enable Force and Kyber Options** | `true` when Force and Kyber options are on. Characters with existing managed Kyber training or a Force Powers entry also count as on. |
| `forceState` | GM (attribute, powers); owners (spend/restore FP) | Current FP, Force casting attribute, known powers. |
| `attackAdjustment` | GM, Character tab | This character's Kyber attack adjustment. |
| `speciesName` (RC56) | GM, sheet pencil or Character tab | Species name shown on this character's sheet instead of the ancestry's Star Wars name. |

## Item flags (on items KyberUI creates or manages)

| Flag | Meaning |
|---|---|
| `managed` | The managed **Kyber Combat Training** feat (older versions used a campaign-specific name; the GM's sync renames it). |
| `runtimeKey` | Managed Force items: the Force Powers spellcasting entry (`universal-force-entry`), the Force statistic feat, individual powers (`force-power:<id>`). |
| `managedSlot`, `powerId`, `sourceUuid`, `blueprintType`, `cost` | Which Force setup slot an item fills, its PF2e source and its FP cost. |
| `workshopManaged`, `workshopSource`, `editHistory` | Kyber Weapon Workshop conversions and undo history. |
| `attunementId` (RC58) | An item bought with AP: which catalog entry it came from. Purchased spells also carry `powerId`/`runtimeKey` `attune:<id>`, `sourceUuid` and `cost` (FP per cast). |
| `starterKey` | Starter Kyber weapons added to World Items. |
| `bladeLighting` | Per-weapon blade light settings and colors. |
| `originalName`, `managedName` (RC57) | An item KyberUI renamed: its name before, and the name KyberUI gave it. Removing the rename restores `originalName` while the item still has `managedName`. |

## Token flags

| Flag | Meaning |
|---|---|
| `bladeIgnition` | Which blades are ignited on a placed token, for its managed light. |

## What KyberUI never changes

PF2e skill slugs, ancestry or item rules, actor and item IDs, class spell slots, Focus Points and compendium entries. Display names (ancestries, languages, skills, species, descriptions) change only what is shown on screen. **Item names (RC57) are the exception:** they rename the real items, after storing each item's PF2e slug so its rules keep working.

## Rolling back to an older KyberUI

Rolling back the module files does **not** remove anything above. Older builds ignore keys they don't know: RC54 and earlier ignore `kyberEnabled`, `icons`, `descriptions` and `speciesName`. RC57 and earlier ignore the Attunement settings; purchased feats stay and keep working, but purchased spells can't be cast until you return to RC58 (the older cast check doesn't know them). Items renamed by RC57 keep their new names after a rollback; remove the renames in RC57 first if you want the original names back. Managed items stay on characters. For a clean rollback, restore a world backup taken before the upgrade.
