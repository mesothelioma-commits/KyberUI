# Kyber weapons and combat

How Kyber weapons work in combat, what Kyber Combat Training adds to a character, and how to make Kyber weapons with the Workshop. Written for KyberUI 0.4.0-rc.66.

KyberUI never replaces PF2e's attack or damage math. Everything below is ordinary PF2e rule elements on a managed feat, so the numbers show up in PF2e's own roll dialogs, modifiers and damage breakdowns.

---

## 1. What counts as a Kyber weapon

A **Kyber weapon** is a PF2e weapon item with the **`kyber` trait**. That's the only test: name, icon and base weapon don't matter. You can add the trait by hand in the weapon's Traits field, or let the Workshop or the starter weapons do it (see sections 5 and 6).

Two exceptions:

- **Handwraps of Mighty Blows are never Kyber weapons**, even if someone adds the trait. A Monk's Handwraps can carry Force damage only through the separate conduit rules in [Handwraps conduit](HANDWRAPS-CONDUIT.md).
- **Melee and ranged differ.** Melee Kyber weapons gain Finesse and have built-in blade lighting. Ranged Kyber weapons (for example the Kyber Carbine) get proficiency, Resonance and the attack adjustment, but no Finesse, and their lighting must be switched on by the GM (see [Blade lighting](BLADE-LIGHTING.md)).

## 2. Kyber Combat Training

When the GM turns on **Force and Kyber options** for a character (Force tab) and **Kyber combat training on** is ticked in Global Kyber Settings (Weapons & Lighting tab), the character gets one managed feat, **Kyber Combat Training**. It holds three or four rules, all limited to items with the `kyber` trait:

| Rule | What you see in PF2e | Effect |
|---|---|---|
| Kyber proficiency | "Kyber proficiency" in the sheet's Attacks list | Kyber weapons use the character's **higher** of simple and martial weapon proficiency, never lower than **Trained**. |
| Kyber Crystal Resonance (Force) | An extra damage line on Kyber Strikes | Adds Force damage dice that grow with level (table below). |
| GM Kyber Attack Adjustment | An untyped modifier on Kyber attack rolls | Only present when the adjustment isn't 0 (section 4). |
| Finesse | The Finesse trait on the weapon | Added to each **melee** Kyber weapon the character owns. |

### Kyber proficiency examples

- A Fighter (simple Expert, martial Expert) uses **Expert** with a Kyber longsword.
- A Wizard (simple Trained, martial Untrained) uses **Trained**: the higher of the two.
- A character untrained in both still uses **Trained**: that's the minimum.

The value follows the character: when PF2e raises a proficiency, KyberUI updates the feat (see section 7).

## 3. Crystal Resonance damage

Every damaging Kyber Strike adds Force damage from the crystal:

| Character level | Resonance dice |
|---|---|
| 1–3 | 1d4 Force |
| 4–11 | 1d6 Force |
| 12–18 | 2d6 Force |
| 19–20 | 3d6 Force |

The dice are added like any PF2e damage dice, so a critical hit doubles them with the rest of the damage. The Character tab shows the current value ("+1d6 Force damage per hit").

**Why don't I see a crossed-out Resonance line on other Strikes?** PF2e normally lists a disabled damage rule as a crossed-out row. Kyber Resonance is hidden instead on Strikes that don't qualify (ordinary weapons, Basic Unarmed), so the damage dialog only shows it where it actually applies.

### Crystal-only bypass (applied by hand)

KyberUI's intended rule is that only the **crystal's Force damage** (the Resonance dice) gets past a target's ordinary resistances and immunities, unless the target has an explicit anti-Kyber exception. The bypass never extends to the weapon's physical damage or to Force spells.

**KyberUI does not automate this.** PF2e applies resistances and immunities normally; the GM adjusts the damage by hand when the bypass matters. The footer of the KyberUI window says so as a reminder.

## 4. Attack adjustments

Two numbers, each a whole number from −10 to +10, are added together into one untyped modifier on Kyber attack rolls:

- **World**: Weapons & Lighting → Global Kyber Settings → *Kyber attack bonus or penalty, all characters*.
- **Character**: Character tab → *Kyber attack adjustment for this character* (GM only), then **Review and save adjustment**.

Example: world +1 and a character's −2 give a −1 "GM Kyber Attack Adjustment" on that character's Kyber attack rolls. When the total is 0 the rule is removed entirely.

Both adjustments show a review of exactly what changes before anything is saved. A character's adjustment can only be saved while that character has Force and Kyber options on.

## 5. Starter Kyber weapons

**Add starter Kyber weapons to World Items** (Weapons & Lighting tab, GM) copies these PF2e weapons into World Items, renamed and given the `kyber` trait:

| World item | PF2e base weapon | Melee? |
|---|---|---|
| Standard Lightsaber | Longsword | Yes (Finesse added) |
| Shoto Lightsaber | Shortsword | Yes (Finesse added) |
| Heavy Lightsaber | Greatsword | Yes (Finesse added) |
| Double-Bladed Lightsaber | Staff | Yes (Finesse added) |
| Saber-Pike | Spear | Yes (Finesse added) |
| Lightdagger | Dagger | Yes (Finesse added) |
| Kyber Carbine | Shortbow | No (ranged) |

Damage, traits, bulk and price come from the PF2e base weapon. Clicking the button again only adds starters that are missing, so it never makes duplicates. If a base weapon can't be found in the PF2e compendiums, it is listed as missing and skipped. Drag the weapons from World Items onto characters as usual.

## 6. Kyber Weapon Workshop (GM)

Open it from **Weapons & Lighting → Open Workshop**. Every action shows a preview first; nothing changes until you confirm the preview.

1. **Find a PF2e weapon.** Search the PF2e compendiums by name and choose a result.
2. **Create or assign.** Give it an optional custom name and inventory icon, then preview. You can **Create in World Items** or **Assign new copy to character** (choose the target character). Base damage and runes are copied from the PF2e source; no bonus runes are granted. If an equivalent managed weapon already exists, the Workshop says so instead of making a copy.
3. **Convert an existing character weapon in place.** Choose a weapon a character already owns and preview the conversion. Conversion keeps the item's ID, name, icon, runes and existing traits; it only adds the `kyber` trait (and Finesse for melee). A weapon that's already Kyber is refused.
4. **Property runes and reversible edits.** Choose up to four of PF2e's own property runes for a Kyber weapon. The number of slots comes from the weapon's potency rune, exactly as in PF2e; if it has no free slots the Workshop says so. Fundamental runes and Automatic Bonus Progression settings are never changed.
   - **Preview last Workshop undo** reverses only the most recent verified Workshop edit on that weapon. If someone changed the weapon since, undo is refused rather than overwriting their change.

What the Workshop never does: grant runes for free, change proficiency or Resonance (those come from Kyber Combat Training), or automate the crystal-only bypass.

## 7. Keeping characters up to date

KyberUI updates the Kyber Combat Training feat automatically on the GM's client when:

- an enabled character's level or weapon proficiencies change;
- a Kyber weapon is added to or changed on an enabled character (this is also when Finesse is added).

A GM must be logged in for these automatic updates. After changing Global Kyber Settings, use **Review changes** (it offers to update every character), or **Check all characters** at any time to find characters that are out of date. Both show exactly what would change and write nothing until you confirm.

Turning **Kyber combat training on** off removes the training rules from every enabled character when you apply the review. KyberUI never removes Finesse or other traits from weapons, because it can't tell them apart from traits a weapon had on its own.

## See also

- [Handwraps conduit](HANDWRAPS-CONDUIT.md): Force damage on a Monk's fists.
- [Blade lighting](BLADE-LIGHTING.md): igniting blades and their light.
- [Troubleshooting](TROUBLESHOOTING.md)
