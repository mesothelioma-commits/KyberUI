# Handwraps conduit (Kyber Monks)

A Monk who fights with fists instead of a lightsaber can channel a Kyber crystal through **Handwraps of Mighty Blows**. KyberUI calls this a **conduit**. This guide covers exactly when the conduit adds Force damage, how the GM sets it up, and what it never does. Written for KyberUI 0.4.0-rc.66.

The conduit is deliberately strict. It never invents a new Strike, never puts the `kyber` trait on a Monk's attacks and never rewrites PF2e's damage formula. It adds one Force damage contribution to specific native PF2e unarmed Strikes, and only while every condition below holds.

---

## 1. What the conduit does

While the conduit is active, a qualifying Strike adds **Kyber Conduit Resonance**: Force damage dice that use the same level table as a Kyber weapon's Crystal Resonance.

| Character level | Conduit dice |
|---|---|
| 1–3 | 1d4 Force |
| 4–11 | 1d6 Force |
| 12–18 | 2d6 Force |
| 19–20 | 3d6 Force |

The dice appear in PF2e's own damage dialog and breakdown, labeled *Kyber Conduit Resonance*, and double on a critical hit like other damage dice. A Strike gets **one** conduit contribution, never two.

## 2. Which Strikes qualify

Every one of these must be true when the Strike is rolled:

1. **The character** is a player character in the Actors directory (a linked actor, not an unlinked token copy) and the player owns it.
2. **The Handwraps** are PF2e's native *Handwraps of Mighty Blows*, owned by that character, with a GM-approved conduit binding (section 3).
3. **Equipped and invested**: the bound Handwraps are worn and invested, and they are the character's **only** equipped, invested Handwraps. A second pair equipped and invested stops the conduit until one is removed.
4. **Powerful Fist**: the character has exactly one copy of PF2e's *Powerful Fist* feat, and its fist Strike is active.
5. **The Strike** is one of:
   - **Fist**: the fist Strike granted by Powerful Fist (the weaponless Monk's Fist);
   - **Tiger Claw**: the Tiger Claw Strike granted by PF2e's own *Tiger Stance* effect, while exactly one Tiger Stance effect is active and unexpired.
6. **No Kyber trait**: the Strike itself does not have the `kyber` trait.

Anything else gets no conduit damage, for example:

- **Basic Unarmed** (a fist without Powerful Fist), kicks, other stance Strikes, or Tiger Claw after Tiger Stance ends;
- Handwraps that are carried but not equipped, or equipped but not invested;
- an unlinked token copy of the character;
- weapons. A Kyber weapon gets Crystal Resonance from Kyber Combat Training instead (see [Kyber weapons and combat](KYBER-WEAPONS.md)).

The conduit is set up per item. It does not depend on the character's Force and Kyber options, on the *Kyber combat training on* switch or on whether the Handwraps are ignited.

### Worked examples

- **Level 5 Monk, Powerful Fist, bound Handwraps worn and invested.** Fist Strike: normal Powerful Fist damage plus **1d6 Force** (Kyber Conduit Resonance).
- **Same Monk enters Tiger Stance.** Tiger Claw Strike: Tiger Claw damage plus **1d6 Force**. The Fist Strike still qualifies too.
- **Tiger Stance ends.** Tiger Claw is gone from the sheet; Fist keeps its conduit damage.
- **The Monk takes the Handwraps off** (unequips them or ends the investment). No conduit damage anywhere until they're worn and invested again. The binding itself stays.
- **Level 12 Monk.** Conduit dice become **2d6 Force**.

## 3. Setting up a conduit (GM)

1. Give the character PF2e's *Handwraps of Mighty Blows* and make sure they are equipped and invested.
2. Open the Handwraps' item sheet. In the window header, click the **Kyber** button (tooltip: *KyberUI Conduit: ignition, colors, lighting and setup*).
3. In **KyberUI — Conduit controls**, choose **Enable conduit**. KyberUI shows the exact change it will make:
   - the Handwraps get one managed rule, *Kyber Conduit Resonance*, and a managed flag;
   - one entry for this character is added to the world's conduit bindings.
4. Read the notice and click **Approve this exact change**. Approve only for a linked player character whose Handwraps aren't secret: every connected client can read which item is bound.

Rules for setup:

- **Exactly one GM** must be logged in, with no one else editing that character. If another GM or another of your browser tabs is editing a conduit, KyberUI stops and says so.
- Only native *Handwraps of Mighty Blows* can be enabled. Other unarmed items are refused.
- One conduit per character. If another item already carries conduit data, resolve that first.
- The item and the world entry must match for the conduit to work. If saving is interrupted halfway, the half-done change does nothing in combat; reopen the sheet, inspect both sides, and approve a fresh removal or enable.
- Other rules on the Handwraps, the character's statistics, traits, runes and lighting are never changed by enabling or removing a conduit.

### Removing a conduit

Open the same Conduit controls (the **Kyber** header button) on the Handwraps and choose **Remove conduit**, then approve. KyberUI removes only its own rule, flag and world entry.

### If the Handwraps were deleted

Deleting the Handwraps never deletes the world entry automatically. When a binding points at an item that no longer exists, the Conduit controls offer **Review missing conduit**, which previews and removes just that one entry after you confirm. KyberUI never rebuilds a deleted item.

## 4. Lighting the Handwraps

Conduit Handwraps can glow like a blade. In the Conduit controls, the item's lighting settings and **Blade Colors** work as described in [Blade lighting](BLADE-LIGHTING.md). Unlike a melee Kyber weapon, Handwraps light only after the GM turns on *Enable blade illumination for this weapon* in their lighting settings. Igniting is separate from combat: conduit damage applies whether or not the Handwraps are lit.

With the optional **PF2e HUD** module, the Fist row in its Actions sidebar also gets Ignite, Extinguish and Colors controls when the conduit is active.

## 5. Troubleshooting

| Symptom | Check |
|---|---|
| No conduit dice on the Fist | Handwraps equipped **and** invested; no second pair equipped and invested; Powerful Fist present once; the character is the linked actor, not a token copy. |
| No conduit dice on Tiger Claw | Tiger Stance active (PF2e's own effect, not a copy), only one Tiger Stance effect on the character. |
| "Only native Handwraps of Mighty Blows can be enabled" | The item isn't PF2e's Handwraps of Mighty Blows. Use the compendium item. |
| "Use one active GM writer…" or another tab is editing | Close other GM sessions or tabs and try again. |
| "Partial binding" or "Recovery required" | A save was interrupted. Reopen the sheet, review, and approve a removal; then enable again. |

## See also

- [Kyber weapons and combat](KYBER-WEAPONS.md)
- [Blade lighting](BLADE-LIGHTING.md)
- [Troubleshooting](TROUBLESHOOTING.md)
