# KyberUI GM guide

KyberUI adds Star Wars–style Force powers, Kyber weapons and lightsaber lighting to Pathfinder 2e in Foundry VTT 14. It uses native PF2e items, rules and rolls; KyberUI only adds managed items, display names and controls around them. Written for KyberUI 0.4.0-rc.66.

**More detail:** [Force Points and Force Powers](FORCE-POWERS.md) · [Kyber weapons and combat](KYBER-WEAPONS.md) · [Handwraps conduit](HANDWRAPS-CONDUIT.md) · [Blade lighting](BLADE-LIGHTING.md) · [Troubleshooting and permissions](TROUBLESHOOTING.md) · [Settings and stored data](SETTINGS-AND-DATA.md)

Open it from **Game Settings → KyberUI** or the **KyberUI** button in the Settings sidebar. The window has a character picker and these tabs:

| Tab | Who | Purpose |
|---|---|---|
| Character | Everyone | Kyber proficiency, damage, weapons; GM: attack adjustment and species name |
| Force | Everyone | Enable Force and Kyber options (GM), Force Points, Force Powers |
| Weapons & Lighting | Everyone | Blade lighting, Kyber Actions; GM: Workshop, starter weapons, Global Kyber Settings |
| Force setup | GM | FP progression, Force Power slots, updating enabled characters |
| Attunement | GM | Attunement Points (AP) per character and the catalog of Force Powers players can buy |
| Names | GM | Star Wars names for ancestries, languages and skills; ancestry icons and descriptions; item names |

Every tab scrolls inside the window. Tabs keep unsaved edits when you switch between them.

---

## 1. Turning a character on

Force and Kyber options are **opt-in per character**. On the **Force** tab, pick the character and click **Enable Force and Kyber Options**. One click:

1. marks the character as enabled;
2. sets the Force casting attribute if none is set: the highest of INT, WIS and CHA (ties go to CHA, then WIS);
3. adds the managed **Kyber Combat Training** feat, if Kyber combat training is on in Global Kyber Settings;
4. adds the Force Powers spellcasting entry and the Force Powers for the character's level, from Force setup.

The button then reads **Update Force and Kyber Options**; clicking it again only fixes what is out of date and keeps an attribute you changed by hand. Characters that already had KyberUI items before RC55 count as enabled.

Change a character's Force casting attribute lower on the Force tab (**Save attribute**).

## 2. Global Kyber Settings (Weapons & Lighting tab)

- **Kyber combat training on**: gives each enabled character the managed Kyber Combat Training feat:
  - Kyber weapons use the character's best simple or martial proficiency (minimum Trained);
  - Kyber hits add Crystal Resonance Force damage that grows with level;
  - melee Kyber weapons gain Finesse.
- **Kyber attack bonus or penalty, all characters**: a flat number from −10 to +10 added to every Kyber attack roll. It adds to each character's own adjustment (Character tab).

**Review changes** shows the new settings and exactly what each enabled character would gain or lose. You can then save and update characters together, or save the settings only. **Check all characters** finds enabled characters that are out of date. Nothing is written until you confirm.

## 3. Force setup tab

- **Force Point progression**: maximum FP at each character level.
- **Force Power slots**: for each Force Power, the PF2e spell or feat that backs it (**Choose**), its type and its FP cost. (In this version casting a slot's power still charges 1 FP for ranked powers and 0 for cantrips; see [Force Points and Force Powers](FORCE-POWERS.md).) A feat keeps its own PF2e rules. Feats that need a per-character choice are skipped and listed.
- **Update enabled characters**: after changing the progression or slots, **Review enabled characters** shows what each would gain, keep or lose. **Apply** writes exactly that preview, and **Download last results** saves a report.

## 4. Attunement: buying Force Powers with AP

Attunement Points (AP) let players buy extra Force Powers from a catalog you build. They are separate from Force Points (FP), which pay for casting.

**Build the catalog** (Attunement tab → *Attunement catalog*):
1. Click **Add spell…** or **Add feat…**, search the PF2e compendiums and pick one. Skill, general, class and ancestry feats all work. Feats that need a per-character choice when added (ChoiceSet or GrantItem rules) can't be bought automatically and are refused.
2. Set the **Name** players see (for example Levitate → *Force Lift*), the **AP** cost, and optionally the **Level** required. Leave Level empty to use the PF2e level: the feat's level, or 2 × spell rank − 1 for spells (cantrips need level 1).
3. For spells, set **FP per cast** (default 1, cantrips 0).
4. Click **Save catalog**.

**Give AP** (Attunement tab, with a character selected at the top): enter a number (negative to take AP away) and an optional reason, then **Save AP change**. The tab shows available, granted and spent AP, everything the character acquired, and recent changes. The total granted can't drop below what has already been spent.

**What players do:** the Force tab shows their AP and an **Acquire Force Powers** button. The window lists every catalog entry with its type, required level, AP cost and status (Available, Owned, Needs level N, Not enough AP). **Buy** is instant, with no approval:
- Spells go into the character's *Force Powers* spellcasting entry under the catalog name, are cast from the Spellcasting tab, heighten like other Force Powers, and spend their FP per cast.
- Feats are added as normal PF2e feats with their own rules.

**Rules for purchases:**
- A GM must be logged in, because the purchase is completed by the GM's client. That's what keeps players from changing their own AP.
- Each purchase checks that the player owns the character, Force and Kyber options are on, the level is high enough, there's enough AP and the power isn't owned yet.
- **Undo a purchase** with *Remove and refund* or *Remove, no refund*. Either one deletes the item from the character.
- Purchased powers are separate from the Force setup slots, so updating characters from Force setup never removes them.

## 5. Names tab: Star Wars names, icons and descriptions

- **World display**: Pathfinder (PF2e names), Star Wars (your names) or Both ("Religion/Force Traditions").
- **Ancestry and languages**: pick a PF2e ancestry, then type its Star Wars name. Below it:
  - **Icon**: **Choose or upload** opens Foundry's file browser, which has an Upload button. **Use PF2e icon** clears it. Icons show in PF2e's ancestry picker (opened from the character sheet) and on the ancestry's own sheet, in Star Wars and Both modes. Only the displayed image changes; the ancestry's saved image stays the PF2e one. The picker's search finds an ancestry by either its Star Wars or its PF2e name.
  - **Star Wars description**: shown on the ancestry's sheet in Star Wars and Both modes. Both keeps the Pathfinder description behind a "Pathfinder description" toggle. Scripts and unsafe links are removed when saved.
  - **Starting languages**, **Additional language choices** and **Other language**: a language name applies everywhere that language appears.
- **Skill names**: the default Force skills, plus any other skill. Rolls always use the original PF2e skill.

**Review and save names** lists every change before saving. Everyone's open sheets update straight away. PF2e data and rolls are never changed.

## 6. Item names (Names tab)

Rename any item for your setting, for example **Healing Potion → Bacta Shot**. This renames the **real items**, not just what's shown on screen.

1. At the bottom of the Names tab, click **Add item…**, search for the item (any compendium item or World Item) and click **Rename this item**.
2. Type the new name. Add as many items as you like. Each variant is its own entry, for example Healing Potion (Minor) and Healing Potion (Lesser).
3. Click **Review and rename items**. The review lists every copy that will be renamed (World Items, every character and NPC, unlinked tokens on scenes) and any copy that someone renamed by hand, which is kept. Nothing changes until you click **Save and rename**.

From then on, new copies (dragged from a compendium, copied from World Items, bought or imported) get the new name automatically.

- **Rules are unaffected.** Before renaming, KyberUI stores the item's PF2e slug from its original name, so rules, effects and macros that refer to it keep working.
- **Change a new name** by editing it and reviewing again; items carrying the old new name follow.
- **Remove an entry** to restore the original name on items that still carry the new name. Items renamed by hand keep their name.
- Compendium entries themselves are never changed.

## 7. Per-character species name

Several characters can share one PF2e ancestry but play different species (for example, three Fetchlings playing Zabrak, Twi'lek and Mirialan). Set a character's species name in either of two places:

- with the **pencil** next to the ancestry on their PF2e character sheet (GM only);
- in the **Character** tab's *Species name on this character's sheet* field.

The display mode still applies: Both shows "Fetchling/Zabrak", Star Wars shows "Zabrak" and Pathfinder shows "Fetchling". The ancestry and all its rules are unchanged. Clear the field to use the ancestry name again.

## 8. Weapons and lighting

Full details: [Kyber weapons and combat](KYBER-WEAPONS.md), [Blade lighting](BLADE-LIGHTING.md) and, for Monks, [Handwraps conduit](HANDWRAPS-CONDUIT.md).

- **Manage Blade Lighting**: light distances (default bright 5 ft, dim 15 ft, saturation 80%), per-weapon overrides, tracking and cleanup for ignited blades. It opens on the selected token.
- **Kyber Actions**: ignite or extinguish blades or Refocus for a placed token. Players have it too.
- **Kyber Weapon Workshop**: create, convert and assign PF2e-based Kyber weapons, choose property runes and undo the last edit, with a preview before every change.
- **Add starter Kyber weapons to World Items**: creates the seven starter weapons (six lightsabers and the Kyber Carbine) if they're missing.
- **Handwraps conduit**: set up on the Handwraps' own item sheet with its **Kyber** header button. Only PF2e's Handwraps of Mighty Blows qualify, and only the Powerful Fist Fist and Tiger Claw (in Tiger Stance) get its Force damage.

When the Party gathers on the map, KyberUI extinguishes the members' blades first. Released members can ignite again.

## 9. Character tab (GM extras)

- **Kyber attack adjustment for this character**, then **Review and save adjustment**. The character must have Force and Kyber options on.
- **Species name** (see section 7).

---

## Data and rollback

See [Settings and stored data](SETTINGS-AND-DATA.md). Back up the world before upgrading; rolling back KyberUI's files does not undo world settings or managed items.
