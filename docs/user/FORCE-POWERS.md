# Force Points and Force Powers

How Force Points (FP), Force Powers, casting, heightening and Refocus work. Written for KyberUI 0.4.0-rc.66.

Force Powers are ordinary PF2e spells (or, if the GM chooses, feats) cast through PF2e's own spellcasting. KyberUI adds a separate pool of Force Points to pay for them and a managed statistic for their attack and DC. Class spell slots, Focus Points and Hero Points are never touched.

---

## 1. What a character gets

When the GM clicks **Enable Force and Kyber Options** on the Force tab, the character gets:

- a **Force casting attribute**: INT, WIS or CHA. If none is set, KyberUI picks the highest of the three (ties go to CHA, then WIS). The GM can change it on the Force tab.
- a managed feat, **Universal Force Statistic**, which supplies the attack and DC below;
- a PF2e spellcasting entry named **Force Powers** (innate), which appears on the sheet's Spellcasting tab;
- the **starting Force Powers** and any extra powers the GM grants (section 4).

## 2. Force Points

| Character level | Maximum FP (default) |
|---|---|
| 1–4 | 3 |
| 5–10 | 5 |
| 11–20 | 7 |

The GM can change this table in **Force setup → Force Point progression** (up to 20 stages, levels 1–20, 0–99 FP).

- **Spend 1 FP** (Force tab) spends a point by hand.
- **Refocus: restore 1 FP** restores one point. Use it after **10 uninterrupted minutes** of Refocus. KyberUI doesn't advance world time or check that the time passed; the table does. The same button is on the sheet's Spellcasting tab, in Kyber Actions, and in the optional PF2e HUD's Spells sidebar.
- FP never goes below 0 or above the maximum. "Force Points are already full" means there's nothing to restore.
- The owner and the GM can spend and restore FP. The current value also shows in the character sheet's header ("FP 3/3").

FP is separate from PF2e's Focus Points: refocusing for a class's focus spells doesn't restore FP, and vice versa.

## 3. Force attack and DC

| Character level | Force proficiency | Proficiency bonus |
|---|---|---|
| 1–8 | Trained | level + 2 |
| 9–16 | Expert | level + 4 |
| 17–20 | Master | level + 6 |

- **Force attack** = proficiency bonus + Force casting attribute modifier.
- **Force DC** = 10 + Force attack.

Example: a level 5 character with CHA +4 has Force attack +11 (5 + 2 + 4) and DC 21. The Force tab shows both, plus the **highest cast rank**, which is half the character's level rounded up (rank 3 at level 5, maximum rank 10).

KyberUI updates the statistic automatically when the character's level or attributes change, while a GM is logged in. If the entry's numbers ever disagree with these formulas, casting is blocked with a "Force statistic mismatch" message instead of rolling against the wrong DC; the GM's **Update this character's Force Powers** fixes it.

## 4. The Force Powers

Every enabled character knows the six **starting powers**; they can't be removed. As characters level up they gain **extra Force training choices**: one at level 3 and another every two levels (5, 7, …), up to nine at level 19. The GM grants each choice on the Force tab (**Choose an additional power**, then **Grant power**). A power can only be chosen once the character meets its minimum level and can cast its base rank.

These are the default powers and the PF2e spells behind them. The GM can back any slot with a different spell or a feat in Force setup.

| Power | PF2e spell | Base rank | Minimum level | Group |
|---|---|---|---|---|
| Force Telekinesis | Telekinetic Hand | Cantrip | 1 | Starting |
| Force Throw | Telekinetic Projectile | Cantrip | 1 | Starting |
| Force Sense | Detect Magic | Cantrip | 1 | Starting |
| Force Jump | Jump | 1 | 1 | Starting |
| Force Speed | Fleet Step | 1 | 1 | Starting |
| Mind Trick | Command | 1 | 1 | Starting |
| Battle Focus | Bless | 1 | 3 | Battle Meditation |
| Battle Suppression | Bane | 1 | 3 | Battle Meditation |
| Force Clarity | Clear Mind | 2 | 3 | Battle Meditation |
| Combat Precognition | Sure Strike | 1 | 3 | Battle Meditation |
| Force Push | Hydraulic Push | 1 | 3 | Telekinesis |
| Force Pull | Gravitational Pull | 1 | 3 | Telekinesis |
| Force Grip | Telekinetic Maneuver | 2 | 3 | Telekinesis |
| Force Lift | Telekinetic Haul | 5 | 9 | Telekinesis |
| Force Fear | Fear | 1 | 3 | Telepathy |
| Force Persuasion | Charm | 1 | 3 | Telepathy |
| Force Weakening | Enfeeble | 1 | 3 | Telepathy |
| Read Thoughts | Mind Reading | 3 | 5 | Telepathy |
| Force Premonition | Augury | 2 | 3 | Force Sense |
| Force Sight | See the Unseen | 2 | 3 | Force Sense |
| Force Hearing | Clairaudience | 3 | 5 | Force Sense |
| Force Vision | Clairvoyance | 4 | 7 | Force Sense |

Players can also buy extra powers with Attunement Points from a catalog the GM builds; see the GM guide, section 4. Purchased powers are separate from these slots.

**About the FP cost in Force setup.** Force setup has an FP cost field for each slot. In this version, casting a slot's power still charges 1 FP for a ranked power and 0 for a cantrip, whatever that field says. Use the Attunement catalog when a power needs a different cost.

## 5. Casting

Cast a power with **Cast** on the Force tab, or from the **Force Powers** entry on the sheet's Spellcasting tab. Either way it's PF2e's normal spell cast, chat card and roll.

- **Cost**: cantrips cost 0 FP and ranked powers cost 1 FP. A power bought with Attunement Points costs the *FP per cast* the GM set in the Attunement catalog instead.
- **Heightening is automatic**: KyberUI casts every Force Power at your **highest cast rank** (or its base rank, if that's higher). At level 7, for example, Force Push (base rank 1) is cast at rank 4. You don't pick a rank, and heightening never costs extra FP. Cantrips heighten the same way PF2e cantrips always do.
- **Checks before casting**: the power must be known, allowed at your level, your Force casting attribute must be set, and you must have enough FP. If anything fails, the cast is blocked with a message and no FP is spent.
- Only the character's owner or the GM can cast.

**Check which powers can be cast** tests every known power without casting or spending FP. Each power shows **Ready** or **Blocked** with the reasons, for example:

| Reason | Meaning |
|---|---|
| Insufficient Force Points | Not enough FP for a ranked power. Refocus first. |
| Power not available at this character level | Below the power's minimum level or cast rank. |
| Force casting attribute not chosen | The GM must set INT, WIS or CHA. |
| Matching PF2e spell not resolved | The backing spell wasn't found in the PF2e compendiums. The GM should check the slot in Force setup. |
| PF2e base rank … conflicts with approved rank … | The PF2e spell's rank differs from the slot's base rank. The GM should review the slot. |
| Multiple compendium matches — GM must review | More than one spell matched the name. The GM should choose one with **Choose** in Force setup. |

## 6. GM tools

- **Update this character's Force Powers** (Force tab) brings the character's Force Powers entry up to date with Force setup and the character's level.
- **Force setup** tab: FP progression, which spell or feat backs each slot and its FP cost, and **Review enabled characters** to update everyone at once, with a preview first. See the [GM guide](GM-GUIDE.md), section 3.

## See also

- [GM guide](GM-GUIDE.md)
- [Player guide](PLAYER-GUIDE.md)
- [Troubleshooting](TROUBLESHOOTING.md)
