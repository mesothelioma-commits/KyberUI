# Installing KyberUI

Requires Foundry VTT 14 and the PF2e system 8.6.0 or later. KyberUI's internal module ID is `tfrs-kyber-alpha`; its folder in `Data/modules` must have that name. Written for KyberUI 0.4.0-rc.66.

## Installing

1. Back up the world.
2. In Foundry's setup screen, open **Add-on Modules → Install Module** and paste this manifest URL:
   `https://github.com/mesothelioma-commits/KyberUI/releases/latest/download/module.json`
   Or download `module.zip` from the latest GitHub release and unpack it into `Data/modules`, so the folder is named `tfrs-kyber-alpha`.
3. Restart the world.

## Updating

Back up the world first. If you installed from the manifest URL, Foundry's **Add-on Modules** tab offers KyberUI updates. Update it, then restart the world and reload every connected browser. After updating, the GM opens KyberUI and runs **Check all characters** (Weapons & Lighting tab) to bring characters up to date; read the release notes on GitHub for anything else to do.

## Uninstalling

1. As GM, open **Manage Blade Lighting**, pause tracking and remove blade lights from each scene (disabling KyberUI doesn't remove lights already placed).
2. Disable KyberUI under Manage Modules, then uninstall it in Add-on Modules.

KyberUI's managed items (Kyber Combat Training, Universal Force Statistic, the Force Powers spellcasting entry and its spells, purchased powers, starter weapons) and its world settings stay in the world. Delete those items by hand, or restore a backup from before KyberUI, for a clean world. See [Settings and stored data](SETTINGS-AND-DATA.md).

## Turning KyberUI on in a world

1. In the world, enable **KyberUI** under Manage Modules.
2. Open **Game Settings → KyberUI**, or the KyberUI button in the Settings sidebar.
3. For each character that should use the Force and Kyber weapons, open the **Force** tab and click **Enable Force and Kyber Options**. See the [GM guide](GM-GUIDE.md).

