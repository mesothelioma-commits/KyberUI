# Troubleshooting, permissions and known limits

Common problems and fixes, who can do what, and what KyberUI deliberately doesn't do. Written for KyberUI 0.4.0-rc.66.

---

## 1. Who can do what

| Action | GM | Character owner | Other players |
|---|---|---|---|
| Turn Force and Kyber options on for a character | Yes | No | No |
| Global Kyber Settings, Force setup, Names, item renames | Yes | No | No |
| Set a character's attack adjustment, species name or Force casting attribute | Yes | No | No |
| Grant extra Force Powers, give or take AP, undo a purchase | Yes | No | No |
| Spend or restore FP, cast Force Powers | Yes | Yes | No |
| Buy Force Powers with AP | Yes | Yes (a GM must be logged in) | No |
| Ignite or extinguish blades | Yes | Yes (one GM must be logged in) | No |
| Choose blade colors | Yes | Yes | No |
| Light distances, tracking, cleanup, per-weapon lighting overrides | Yes | No | No |
| Kyber Weapon Workshop, starter weapons | Yes | No | No |
| Set up a Handwraps conduit | Yes (exactly one GM logged in) | No | No |
| Use the KyberUI window | All tabs, every character | Character, Force and Weapons & Lighting tabs, for characters they own | Same, for their own characters only |

Several actions run on the GM's client even when a player starts them: Attunement purchases, scene lights, and the automatic updates when a character levels up. Keep a GM logged in during play.

## 2. Common problems

### Characters and Kyber combat

| Symptom | Fix |
|---|---|
| A character has no Kyber proficiency, Resonance or Force Powers | The GM clicks **Enable Force and Kyber Options** on the Force tab for that character. |
| Kyber proficiency or Resonance dice didn't change after levelling up | A GM must be logged in when the level changes. Otherwise use **Check all characters** (Weapons & Lighting) and apply the update. |
| Settings changed but characters didn't | **Review changes** offers *Save settings only*. Use **Check all characters** and then **Update**. |
| Old item names still show (for example an old prefix on Kyber Combat Training) | Run **Check all characters**, then **Update**. Items you renamed by hand are left alone. |
| "Blocked" in a character review | The review names the reason, usually a character changed since the preview. Review again. |
| Finesse stays after turning Kyber combat training off | Expected: KyberUI never removes traits from weapons. Remove Finesse by hand if you want it gone. |
| Force damage isn't bypassing a resistance | The crystal-only bypass is applied by hand; see [Kyber weapons and combat](KYBER-WEAPONS.md), section 3. |
| A Monk's fists get no Force damage | See the checklist in [Handwraps conduit](HANDWRAPS-CONDUIT.md), section 5. |

### Force Powers and Attunement

| Symptom | Fix |
|---|---|
| "Insufficient Force Points" | Refocus (10 minutes) and **Refocus: restore 1 FP**. |
| "Force statistic mismatch" | The GM clicks **Update this character's Force Powers** on the Force tab. |
| A power isn't in the Force Powers entry | The GM clicks **Update this character's Force Powers**. Use **Check which powers can be cast** to see why a power is blocked. |
| A purchase does nothing | A GM must be logged in: the GM's client completes purchases. |
| "Not enough AP" or "Needs level N" | The GM can give AP on the Attunement tab; the level requirement is set in the catalog. |

### Names and icons

| Symptom | Fix |
|---|---|
| Star Wars names don't show | Check **World display** on the Names tab is *Star Wars* or *Both*, then save. |
| A custom ancestry icon doesn't show | Icons show in PF2e's ancestry picker and on the ancestry's sheet, in Star Wars and Both modes only. Check the path opens in Foundry's file browser. |
| A skill roll uses the wrong skill | It can't: Star Wars names change labels only, and rolls always use the PF2e skill. Check the PF2e skill on the sheet. |

### Lighting

See the table in [Blade lighting](BLADE-LIGHTING.md), section 6.

### The KyberUI window

| Symptom | Fix |
|---|---|
| A tab doesn't scroll to the bottom | Resize the window or the browser; each tab scrolls inside the window. |
| Unsaved edits on another tab | Switching tabs keeps them. Closing the window or saving another section can discard them. |

## 3. Known limits

- **One GM at a time.** Several features (scene lights, conduit setup, gathering the Party) refuse to run while two GM accounts are connected, and KyberUI can't coordinate two GM browser tabs. Running two GMs at once has not been proven safe.
- **Crystal-only bypass** of resistances and immunities is not automated.
- **No NPC Force system.** Force Points and Force Powers are for player characters.
- **Refocus time isn't checked.** The table decides when 10 minutes have passed.
- **Force setup's FP cost field** doesn't change the casting cost of slot powers in this version (see [Force Points and Force Powers](FORCE-POWERS.md)).
- **Display names are display only.** Star Wars names for ancestries, languages and skills change what's shown, not the data, so other modules and macros still see PF2e names. Item renames are the exception: they rename the real items.
- **Rolling back** to an older KyberUI doesn't remove saved settings or managed items. See [Settings and stored data](SETTINGS-AND-DATA.md).

## 4. Reporting a problem

Note the KyberUI version (bottom of the KyberUI window), your Foundry and PF2e versions, whether you were GM or player, and the exact message. A screenshot of the window and of the browser console (F12) helps. Send these details to whoever runs your game, or report them on the KyberUI GitHub repository.
