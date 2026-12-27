// ==UserScript==
// @name         Douyin Custom Keyboard Shortcuts
// @namespace    http://tampermonkey.net/
// @version      1.1.1
// @description  Douyin web shortcuts: 1 / 2 / 3 / 4 set the playback rate to 1x / 1.5x / 2x / 3x, [ / ] step it down / up, \ toggles between the current rate and 1x (1x <-> 2x when already at 1x), all through the player's own 倍速 menu so the rate sticks for the following videos; ; / ' seek back / forward 5 seconds; - / = skip forward 1 / 5 minutes.
// @author       kyleczhang
// @match        https://www.douyin.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=douyin.com
// @license      MIT
// @downloadURL  https://raw.githubusercontent.com/kyleczhang/tampermonkey-scripts/refs/heads/main/douyin-custom-keyboard-shortcuts.js
// @updateURL    https://raw.githubusercontent.com/kyleczhang/tampermonkey-scripts/refs/heads/main/douyin-custom-keyboard-shortcuts.js
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  "use strict";

  const LOG_TAG = "[Douyin Shortcuts]";

  // Items of the 倍速 menu inside each player; `data-id` holds the rate as a
  // string such as "1.0" or "1.5". The menu currently offers
  // 0.75 / 1.0 / 1.25 / 1.5 / 1.75 / 2.0 / 3.0.
  const RATE_ITEM_SELECTOR = ".xgplayer-playratio-item";
  // Where \ goes from 1x when it has no earlier rate to return to.
  const TOGGLE_DEFAULT_RATE = 2;
  const TOAST_CLASS = "tm-douyin-toast";
  const TOAST_DURATION = 1200;

  // The rate \ last switched away from, so the next \ can return to it. Any
  // other rate shortcut clears it: after an explicit pick, the picked rate is
  // the one to toggle against.
  let toggleBackRate = null;

  function isOnScreen(el) {
    const rect = el.getBoundingClientRect();
    return rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
  }

  // Douyin keeps neighbouring feed videos (and the page behind a video modal)
  // mounted, so there are always several xgplayer instances on the page.
  // `window.player` is the one Douyin itself treats as current: it is
  // repointed whenever the feed moves on to a video or a modal opens. It is
  // NOT cleared when the feed moves on to a live stream (which has its own
  // player, no xgplayer), so it can be left pointing at a video that has
  // scrolled off screen; only trust it while it is on screen. Otherwise fall
  // back to an on-screen xgplayer video that is playing, and with none (a live
  // stream is showing) there is nothing to control.
  function getPlayer() {
    const player = window.player;
    if (
      player &&
      player.root instanceof Element &&
      player.root.isConnected &&
      player.video instanceof HTMLVideoElement &&
      isOnScreen(player.root)
    ) {
      return { root: player.root, video: player.video };
    }
    for (const video of document.querySelectorAll(".xgplayer video")) {
      if (!video.paused && isOnScreen(video)) {
        return { root: video.closest(".xgplayer"), video };
      }
    }
    return null;
  }

  // Douyin shows no feedback of its own for rate changes or seeks (the control
  // bar auto-hides), so flash a small toast over the player. It lives inside
  // the player root so it also shows in (web) fullscreen.
  function showToast(root, text) {
    let toast = root.querySelector("." + TOAST_CLASS);
    if (!toast) {
      toast = document.createElement("div");
      toast.className = TOAST_CLASS;
      Object.assign(toast.style, {
        position: "absolute",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        padding: "8px 18px",
        borderRadius: "8px",
        background: "rgba(0, 0, 0, 0.6)",
        color: "#fff",
        fontSize: "16px",
        fontWeight: "500",
        pointerEvents: "none",
        zIndex: "100",
        opacity: "0",
        transition: "opacity 0.2s",
      });
      root.appendChild(toast);
    }
    toast.textContent = text;
    toast.style.opacity = "1";
    clearTimeout(toast.hideTimer);
    toast.hideTimer = setTimeout(() => {
      toast.style.opacity = "0";
    }, TOAST_DURATION);
  }

  // The 倍速 menu's entries, slowest first.
  function getRateItems(root) {
    return Array.from(root.querySelectorAll(RATE_ITEM_SELECTOR), (item) => ({
      item,
      rate: Number(item.dataset.id),
    }))
      .filter(({ rate }) => Number.isFinite(rate))
      .sort((a, b) => a.rate - b.rate);
  }

  // Picking an item in the 倍速 menu is the only path that runs Douyin's full
  // rate logic: it sets the rate, updates the control-bar label, and saves it
  // to sessionStorage (`player_playbackratio`), which every newly created
  // player reads, so the rate carries over to the next video. Setting
  // `video.playbackRate` directly would be undone on the next swipe.
  // Returns false when the menu has no such rate (e.g. a live stream has no
  // menu at all), so the key is left alone.
  function applyRate({ root }, rate) {
    const entry = getRateItems(root).find((e) => e.rate === rate);
    if (!entry) {
      console.warn(LOG_TAG, "No 倍速 menu item for " + rate + "x");
      return false;
    }
    entry.item.click();
    showToast(root, rate + "x");
    return true;
  }

  function setRate(player, rate) {
    toggleBackRate = null;
    return applyRate(player, rate);
  }

  // Move one entry up (direction 1) or down (-1) the 倍速 menu. At either end
  // the rate stays put and the toast just shows it.
  function stepRate(player, direction) {
    const rates = getRateItems(player.root).map((e) => e.rate);
    if (rates.length === 0) {
      return false;
    }
    toggleBackRate = null;
    const current = player.video.playbackRate;
    const next =
      direction > 0
        ? rates.find((rate) => rate > current)
        : rates.findLast((rate) => rate < current);
    if (next === undefined) {
      showToast(player.root, current + "x");
      return true;
    }
    return applyRate(player, next);
  }

  // Away from 1x, drop to 1x and remember the rate to come back to. At 1x, go
  // back to that rate, or to 2x if there is none (so starting from 1x the key
  // flips between 1x and 2x).
  function toggleRate(player) {
    const current = player.video.playbackRate;
    if (current === 1) {
      return applyRate(player, toggleBackRate ?? TOGGLE_DEFAULT_RATE);
    }
    if (!applyRate(player, 1)) {
      return false;
    }
    toggleBackRate = current;
    return true;
  }

  // Same mechanism as Douyin's own ← / → (which assign the new time
  // directly); the time is clamped to the video, so overshooting the end lands
  // on the end and Douyin does whatever it does when a video finishes.
  function seekBy({ root, video }, seconds, label) {
    if (!Number.isFinite(video.duration)) {
      return false;
    }
    video.currentTime = Math.min(
      Math.max(video.currentTime + seconds, 0),
      video.duration,
    );
    showToast(root, label);
    return true;
  }

  // `repeat` lets a held key keep firing, which suits stepping and seeking but
  // not jumping to a fixed rate or toggling.
  const SHORTCUTS = {
    1: { run: (p) => setRate(p, 1) },
    2: { run: (p) => setRate(p, 1.5) },
    3: { run: (p) => setRate(p, 2) },
    4: { run: (p) => setRate(p, 3) },
    "[": { run: (p) => stepRate(p, -1), repeat: true },
    "]": { run: (p) => stepRate(p, 1), repeat: true },
    "\\": { run: (p) => toggleRate(p) },
    ";": { run: (p) => seekBy(p, -5, "-5s"), repeat: true },
    "'": { run: (p) => seekBy(p, 5, "+5s"), repeat: true },
    "-": { run: (p) => seekBy(p, 60, "+1min"), repeat: true },
    "=": { run: (p) => seekBy(p, 5 * 60, "+5min"), repeat: true },
  };

  // Search box, comment and danmaku inputs (the latter are contenteditable).
  function isTyping(el) {
    return (
      el instanceof Element &&
      (el.closest("input, textarea") !== null || el.isContentEditable)
    );
  }

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) {
        return;
      }
      // e.key covers both the top-row and the numpad digits / minus.
      const shortcut = SHORTCUTS[e.key];
      if (!shortcut || (e.repeat && !shortcut.repeat) || isTyping(e.target)) {
        return;
      }
      const player = getPlayer();
      if (player && shortcut.run(player)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
})();
