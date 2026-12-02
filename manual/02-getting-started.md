---
title: Getting Started
description: Choose how to try or install Marchyo and learn the first desktop shortcuts.
---

## Choose a starting point

- [Try Marchyo in a VM](https://marchyo.org/docs/guides/try-in-a-vm/). Run the
  reference desktop on an x86_64 Linux host with Nix and QEMU acceleration.
- [Add Marchyo to existing NixOS](https://marchyo.org/docs/quickstart/). Keep your
  host and account settings, build the new configuration, and test the desktop
  before switching permanently.
- [Install on a new machine](https://marchyo.org/docs/guides/installation/).
  Boot a Marchyo installer, partition the disk with a declarative layout, and
  install your host.

## Your first session

`Super` is the Windows or Command key. Press `Super + R` to open the app
launcher, `Super + Return` for a terminal, and `Super + K` for the searchable
shortcut list. [Navigation](./04-navigation.md) covers windows and workspaces.

For lasting changes, edit your Nix configuration and rebuild. Try changing
`marchyo.defaults.browser` to `"firefox"`. The [Marchyo CLI](./08-the-marchyo-cli.md)
also handles everyday tasks such as switching themes and capturing the screen.
[Updating](./10-updating.md) explains how to update and return to an earlier
generation.

<!-- Assisted-by: Codex:gpt-6 -->
