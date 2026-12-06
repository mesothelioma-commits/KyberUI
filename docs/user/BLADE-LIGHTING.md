# Blade lighting

Igniting a Kyber blade puts a real light on the scene around its token. This guide covers igniting and extinguishing, colors, light distances, tracking, the Party, and cleaning up. Written for KyberUI 0.4.0-rc.66.

Blade light is ordinary Foundry scene lighting. It works with vision, darkness and walls like any other light, and it never adds a bonus, a condition or anything else to the rules.

---

## 1. Which items can light up

| Item | Lighting |
|---|---|
| Melee Kyber weapon (for example the Standard Lightsaber) | Built in: always available. |
| Ranged Kyber weapon (for example the Kyber Carbine) | Off until the GM turns on *Enable blade illumination for this weapon*. |
| Conduit Handwraps (see [Handwraps conduit](HANDWRAPS-CONDUIT.md)) | Off until the GM turns it on, as for ranged weapons. |
| Any other item | Never. |

Lighting settings live on the weapon, so linked tokens of the same character share them. Each placed token is still ignited separately.

## 2. Igniting and extinguishing

The weapon's owner (or the GM) can ignite or extinguish a blade for a token **placed on the current scene**. In the rules, igniting is labeled as one action. There are three ways:

- **Character sheet**: on the Actions tab, each Kyber weapon's Strike has **Ignite** / **Extinguish** and **Colors** buttons.
- **Kyber Actions** (KyberUI window → Weapons & Lighting → **Kyber Actions**): choose the token and weapon, then Ignite or Extinguish. The same window has **Refocus +1 FP (10 min)**.
- **Hotbar macros**: in Kyber Actions, **Create Ignite macro** makes a macro in Foundry's Macros directory. Drag it to your hotbar. Select exactly one of your own tokens before using it.

With the optional **PF2e HUD** module, its Actions sidebar shows the same controls.

Rules:

- **Exactly one GM must be logged in.** The GM's client creates and moves the scene lights. With no GM, or two GMs, KyberUI refuses to change scene lights and says why.
- The weapon must belong to the token's actor. If the scene or the selected token changes while a window is open, KyberUI asks you to select again rather than guessing.
- A lit token shows a small colored dot per ignited blade (up to five) along its lower edge, in the blade's colors; a two-colored blade shows both. The dots are drawn only on your screen, and only after KyberUI has confirmed the light really exists on the scene.

## 3. Colors (players and GM)

**Blade Colors** (Weapons & Lighting tab for players; also the Colors buttons) lets the owner pick:

- **Primary blade color**;
- **Use a second blade color** and a **Secondary blade color**, for two-colored blades such as a double-bladed saber.

Players can save colors even before the GM has turned on lighting for a ranged weapon or Handwraps; the colors apply once lighting is on. Light distances are always the GM's.

## 4. Manage Blade Lighting (GM)

Open it from **Weapons & Lighting → Manage Blade Lighting**. It opens on the selected token.

### World lighting defaults

| Setting | Default |
|---|---|
| Bright radius | 5 feet |
| Outer dim radius | 15 feet |
| Blade color saturation | 80% |

**Review and save defaults** shows the change first. Every weapon without its own override uses these.

### Weapon lighting overrides

Pick a token and its weapon, then:

- **Enable blade illumination for this weapon** (ranged weapons and Handwraps only; melee Kyber weapons are always on);
- **Override world radii**: the weapon's own bright and outer dim distances;
- **Override world saturation**: the weapon's own color saturation;
- **Use two blade colors** with primary and secondary colors.

**Review and save weapon lighting** shows the change first. Lit tokens update straight away while tracking is on.

### Follow blade movement (tracking)

When tracking is **on**, blade lights follow their tokens as they move. When it's **paused**, existing lights stay where they were last placed.

- Turning tracking on needs **exactly one GM** logged in. Keep that GM's browser tab open while players move: KyberUI can't yet hand tracking over between two GM tabs.
- Pause tracking before maintenance or cleanup (below).

### Maintenance

| Button | What it does |
|---|---|
| Check and fix this token's lights | Compares the token's ignited blades with the lights on the scene, and fixes that token only. |
| Review stranded lights for this weapon | Finds this weapon's lights that were left behind somewhere and offers to remove them. |
| Review lights left by removed tokens | Finds blade lights whose token was deleted. |
| Review removal of all blade lights in this Scene | Removes every KyberUI blade light from the scene, for a clean reset. |

Each one lists what it found and removes nothing until you confirm. Only lights KyberUI made and can verify are removed; ordinary scene lights such as torches are never touched.

**Before disabling KyberUI**, pause tracking and remove blade lights here. Disabling the module doesn't delete lights that are already on scenes.

## 5. The Party

When the GM gathers the Party on the map (PF2e's retrieve-members button on the Party token), KyberUI first extinguishes every gathered member's blades and confirms their lights are gone, then lets PF2e gather. Released members come back with blades off; their owners can ignite again.

If KyberUI can't verify a member's light, a member changes during the gather, or a second GM is logged in, the gather pauses with a warning and the members stay on the scene. Check the token it names, then gather again.

## 6. Troubleshooting

| Symptom | Check |
|---|---|
| Ignite does nothing or reports no GM | Exactly one GM must be logged in. |
| The light stays behind when the token moves | Tracking is paused: turn on *Follow blade movement*. |
| Colors saved but no light on a carbine or Handwraps | The GM must turn on *Enable blade illumination for this weapon*. |
| Old lights left on the map | Use the Maintenance reviews in Manage Blade Lighting. |
| No colored dot on a lit token | It only appears once the light is confirmed; reselect the token or use *Check and fix this token's lights*. |

## See also

- [Kyber weapons and combat](KYBER-WEAPONS.md)
- [Troubleshooting](TROUBLESHOOTING.md)
