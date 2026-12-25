# Global (headless-safe): nix daemon settings, store cleanup and optimisation.
{ config, lib, ... }:
let
  # marchyo's binary caches. caches.json is plain data so other tooling can
  # read the same list. They are plain list definitions, so a host's own
  # nix.settings.substituters / trusted-public-keys merge with them (and
  # lib.mkForce replaces them); ncro (modules/nixos/ncro.nix) routes whatever
  # the merged substituter list ends up holding.
  inherit ((builtins.fromJSON (builtins.readFile ./caches.json))) caches;
  inherit (config.marchyo.nix) extraCaches buildLimits;
  idleBuilds = buildLimits.enable && buildLimits.idlePriority;
  cacheUrls = map (c: c.url) (caches ++ extraCaches);
  cacheKeys = lib.filter (k: k != null) (map (c: c.publicKey) (caches ++ extraCaches));
in
{
  nix = {
    settings = {
      trusted-users = config.marchyo.nix.trustedUsers;
      # The daemon frees space mid-build: collect down to max-free once less than min-free remains.
      min-free = lib.mkDefault (10 * 1024 * 1024 * 1024);
      max-free = lib.mkDefault (50 * 1024 * 1024 * 1024);
      tarball-ttl = lib.mkDefault 604800;
      download-buffer-size = lib.mkDefault "256M";
      builders-use-substitutes = true;
      experimental-features = [
        "nix-command"
        "flakes"
      ];
      substituters = cacheUrls;
      trusted-substituters = cacheUrls;
      trusted-public-keys = cacheKeys;
    };
    optimise.automatic = lib.mkDefault true;
    daemonCPUSchedPolicy = lib.mkIf idleBuilds (lib.mkDefault "idle");
    daemonIOSchedClass = lib.mkIf idleBuilds (lib.mkDefault "idle");
  };

  # Hosts that schedule nix.gc themselves keep it; the rest get nh.
  programs.nh = lib.mkIf (!config.nix.gc.automatic) {
    enable = lib.mkDefault true;
    clean = {
      enable = lib.mkDefault true;
      dates = lib.mkDefault "weekly";
      extraArgs = lib.mkDefault "--keep 10 --keep-since 14d";
    };
  };

  systemd.slices.nix-build = lib.mkIf buildLimits.enable {
    description = "Nix builds";
    sliceConfig = {
      MemoryHigh = buildLimits.memoryHigh;
      MemoryMax = buildLimits.memoryMax;
    };
  };

  systemd.services.nix-daemon.serviceConfig = lib.mkIf buildLimits.enable {
    Slice = "nix-build.slice";
    OOMScoreAdjust = 500;
    OOMPolicy = "continue";
  };

  # nh clean logs one line per deleted store path, tens of thousands per run.
  systemd.services.nh-clean.serviceConfig =
    lib.mkIf (!config.nix.gc.automatic && config.programs.nh.clean.enable)
      {
        LogRateLimitIntervalSec = "30s";
        LogRateLimitBurst = 200;
      };
}
