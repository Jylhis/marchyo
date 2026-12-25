_: {
  refs.headless = {
    # nh clean logs one line per deleted store path, so its unit is rate limited.
    eval-nix-settings-nh-clean-log-rate-limit =
      c:
      let
        sc = c.systemd.services.nh-clean.serviceConfig;
      in
      sc.LogRateLimitIntervalSec == "30s" && sc.LogRateLimitBurst == 200;
  };
}
