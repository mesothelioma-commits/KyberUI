# KyberUI player guide

KyberUI brings the Force and Kyber weapons (lightsabers) to your Pathfinder 2e character. Your GM turns it on for your character. Written for KyberUI 0.4.0-rc.66.

Open **Game Settings → KyberUI** or the **KyberUI** button in the Settings sidebar. You see the characters you own and three tabs: Character, Force, and Weapons & Lighting. Pick a character at the top.

**More detail:** [Force Points and Force Powers](FORCE-POWERS.md) · [Kyber weapons and combat](KYBER-WEAPONS.md) · [Handwraps conduit](HANDWRAPS-CONDUIT.md) · [Blade lighting](BLADE-LIGHTING.md) · [Troubleshooting](TROUBLESHOOTING.md)

---

## Character tab

- **Kyber proficiency**: Kyber weapons use the **higher** of your simple and martial weapon proficiency, and never less than Trained. It's listed as "Kyber proficiency" in your sheet's Attacks list.
- **Force damage per hit**: every Kyber weapon hit adds Crystal Resonance Force damage: 1d4 at levels 1–3, 1d6 at 4–11, 2d6 at 12–18, 3d6 at 19–20. It's part of PF2e's normal damage roll and doubles on a critical hit.
- **Kyber weapons**: the Kyber weapons you own. A weapon is Kyber if it has the `kyber` trait; melee Kyber weapons also get Finesse.
- **Species**: shown if your GM set a species name for your character.

Your GM may give your Kyber attacks a bonus or penalty; it appears on attack rolls as "GM Kyber Attack Adjustment".

## Force tab

- **Force and Kyber options**: whether they're on for this character. If they're off, ask your GM.
- **Force Points (FP)**: a separate pool from Focus Points. You have 3 FP at levels 1–4, 5 at 5–10 and 7 at 11–20, unless your GM changed it.
  - **Spend 1 FP**: spends one point by hand.
  - **Refocus: restore 1 FP**: use it after 10 uninterrupted minutes of Refocus. The table decides when the time has passed.
- **Force attack and DC**, your Force proficiency and your **highest cast rank** (half your level, rounded up).
- **Force Powers**: everything you know. Cast with **Cast**, or from the **Force Powers** entry on your sheet's Spellcasting tab.
  - Cantrips are free. Ranked powers cost 1 FP each cast.
  - Powers are cast automatically at your highest cast rank, so they get stronger as you level, at no extra FP.
  - If you don't have enough FP, the cast is stopped and nothing is spent.
- **Check which powers can be cast** tests every power without casting or spending FP, and says why any power is blocked.

Your character sheet header also shows your current FP, and the Spellcasting tab has a Refocus button.

You start with six powers: Force Telekinesis, Force Throw, Force Sense, Force Jump, Force Speed and Mind Trick. You gain an extra Force training choice at level 3 and every two levels after; your GM grants the power you pick.

### Attunement: acquiring Force Powers

Your GM gives you **Attunement Points (AP)**. The Force tab shows your AP; click **Acquire Force Powers** to see what you can learn. Each entry shows its type, required level, AP cost and status (Available, Owned, Needs level N, Not enough AP).

- **Buy** is instant, with no approval step.
- A spell appears in the Force Powers entry on your Spellcasting tab and costs the FP shown each time you cast it.
- A feat appears with your other feats and works like any PF2e feat.
- Your GM must be logged in for a purchase to go through. Only your GM can give AP or undo a purchase.

## Weapons & Lighting tab

- **Blade Colors**: choose your blade's primary color and, if you like, a second color for two-colored blades.
- **Kyber Actions**: ignite or extinguish your blades or Refocus for your placed token. You can also make a hotbar macro for igniting.

Your Kyber weapon Strikes on the sheet's Actions tab also have **Ignite**, **Extinguish** and **Colors** buttons.

Things to know about blades:

- Your token must be placed on the current scene, and one GM must be logged in, for a blade to light up.
- A lit blade lights the area around your token like any Foundry light; it doesn't change rolls.
- A lit token shows a small dot in each lit blade's colors.
- When the GM gathers the Party, your blades go out first. Ignite them again after the Party is released.
- Melee Kyber weapons can always light up. A Kyber Carbine or conduit Handwraps light only once your GM turns lighting on for them; you can choose colors before then.

## Monks: Handwraps conduit

If you fight with Powerful Fist, your GM can make your *Handwraps of Mighty Blows* a Kyber conduit. While they're equipped and invested, your Fist (and Tiger Claw in Tiger Stance) adds the same Force damage dice as a Kyber weapon. See [Handwraps conduit](HANDWRAPS-CONDUIT.md) for the exact rules.

## Names on your sheet

Your GM can show Star Wars names for ancestries, languages and skills, for example *Religion/Force Traditions*. Only the names change; every roll still uses the PF2e skill. Your GM may also rename items, for example Healing Potion → Bacta Shot; they work exactly as before.
