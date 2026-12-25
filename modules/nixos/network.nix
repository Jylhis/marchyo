# NetworkManager is marchyo's default network stack on desktops and laptops. A
# headless host (marchyo.desktop.enable = false) has no use for it, nor for the
# wpa_supplicant and ModemManager services it pulls in. mkDefault so a host can
# override either way without lib.mkForce.
{ config, lib, ... }:
let
  check = config.marchyo.network.connectivityCheck;
in
{
  networking = {
    networkmanager = {
      enable = lib.mkDefault config.marchyo.desktop.enable;
      # Do NOT set wifi.backend = "iwd": iwd 3.12 segfaults during roaming
      # (network_info_get_roam_frequencies via an 802.11k neighbor report) in
      # multi-AP environments, dropping the connection repeatedly. See
      # docs/gotchas.md ("iwd backend Wi-Fi crashes").
      settings.connectivity = lib.mkIf check.enable {
        inherit (check) uri response;
        interval = toString check.interval;
      };
    };
  };
}
