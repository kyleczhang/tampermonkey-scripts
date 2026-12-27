// ==UserScript==
// @name         Bilibili Custom Keyboard Shortcuts
// @namespace    http://tampermonkey.net/
// @version      1.3.0
// @description  Custom Bilibili video page shortcuts: n / p go to the next / previous episode by clicking the player's native 下一个 / 上一个 buttons; 1 / 2 / 3 / 4 switch the playback rate to 1x / 1.5x / 2x / 3x through the player API, with the player's own toast as feedback; 9 jumps to the end of the video; j removes the current video from 稍后再看 and goes to the next one; - / = skip forward 1 / 5 minutes.
// @author       kyleczhang
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/list/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=bilibili.com
// @license      MIT
// @downloadURL  https://raw.githubusercontent.com/kyleczhang/tampermonkey-scripts/refs/heads/main/bilibili-custom-keyboard-shortcuts.js
// @updateURL    https://raw.githubusercontent.com/kyleczhang/tampermonkey-scripts/refs/heads/main/bilibili-custom-keyboard-shortcuts.js
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  const LOG_TAG = "[Bilibili Shortcuts]";

  // Bilibili's own player control buttons. Clicking these (rather than
  // re-dispatching a key event) triggers the genuine episode-switch logic with a
  // real, trusted click and doesn't depend on the player honoring synthetic keys.
  const NEXT_SELECTOR = ".bpx-player-ctrl-next";
  const PREV_SELECTOR = ".bpx-player-ctrl-prev";

  // Key -> playback rate. 3x isn't in Bilibili's 倍速 menu, but the player API
  // accepts it and the control bar shows "3.0x".
  const RATES = {
    1: 1,
    2: 1.5,
    3: 2,
    4: 3,
  };
  const TOAST_DURATION = 1500;

  const TOVIEW_DEL_URL = "https://api.bilibili.com/x/v2/history/toview/del";
  const REQUEST_TIMEOUT_MS = 10000;
  // How long j ignores further presses for the same video.
  const REMOVE_GUARD_MS = 3000;

  // Don't hijack shortcut keys while the user is typing somewhere.
  function isTyping(el) {
    if (!el) {
      return false;
    }
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") {
      return true;
    }
    return (
      el.isContentEditable === true ||
      !!el.closest('[contenteditable=""], [contenteditable="true"]')
    );
  }

  function clickControl(selector) {
    // Resolve the button at press time: Bilibili is an SPA that remounts the
    // player on navigation, so a cached reference would go stale.
    const btn = document.querySelector(selector);
    if (!btn) {
      // No prev/next on a standalone video — nothing to do.
      return;
    }
    btn.click();
  }

  // The live player (@grant none runs in the page, so this is reachable).
  // Resolved at press time for the same SPA-remount reason as above.
  function getPlayer() {
    const player = window.player;
    return player && typeof player.setPlaybackRate === "function"
      ? player
      : null;
  }

  function showToast(player, text) {
    // The toast is cosmetic — never let it break the rate change.
    try {
      player.toast.create({ text, duration: TOAST_DURATION });
    } catch {}
  }

  function getVideo() {
    return document.querySelector(".bpx-player-video-wrap video");
  }

  function seekToEnd() {
    const video = getVideo();
    if (!video || !isFinite(video.duration)) {
      return;
    }
    // Land exactly on the end so the player treats the video as finished
    // (and auto-plays the next episode if that's switched on).
    video.currentTime = video.duration;
  }

  function seekForward(seconds) {
    const video = getVideo();
    if (!video || !isFinite(video.duration)) {
      return;
    }
    // Clamp to the end; overshooting lands on the end just like seekToEnd.
    video.currentTime = Math.min(video.currentTime + seconds, video.duration);
  }

  // The delete button of the playing video in the 稍后再看 playlist panel. It is
  // hidden until hovered, but still clickable from code. Only trusted on the
  // 稍后再看 list: in the owner's 收藏夹 the same button would remove a favorite.
  function getListDeleteButton(bvid) {
    if (!location.pathname.startsWith("/list/watchlater")) {
      return null;
    }
    return document.querySelector(
      '.action-list-item-wrap[data-key="' + bvid + '"] .del-btn',
    );
  }

  // The same request Bilibili's own 稍后再看 toggle sends. That toggle can't be
  // clicked instead: it always starts out as "not added", so it would add.
  async function removeFromWatchLater(aid) {
    const csrf = document.cookie.match(/(?:^|;\s*)bili_jct=([^;]+)/);
    if (!csrf) {
      throw new Error("未登录");
    }
    const res = await fetch(TOVIEW_DEL_URL, {
      method: "POST",
      credentials: "include",
      body: new URLSearchParams({ aid, csrf: csrf[1] }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const json = await res.json();
    if (json.code !== 0) {
      throw new Error(json.message || "code " + json.code);
    }
  }

  // The video j was last pressed on. Deleting the same list item twice corrupts
  // the page's playlist, so repeated presses have to be ignored until the
  // player has moved on.
  let removingBvid = null;

  async function removeAndGoNext() {
    const player = getPlayer();
    const { aid, bvid } = (player && player.getManifest()) || {};
    if (!aid || !bvid || bvid === removingBvid) {
      return;
    }
    removingBvid = bvid;
    setTimeout(() => {
      if (removingBvid === bvid) {
        removingBvid = null;
      }
    }, REMOVE_GUARD_MS);

    const deleteBtn = getListDeleteButton(bvid);
    if (deleteBtn) {
      // Bilibili's handler does the whole job: it removes the video, updates the
      // list and, as this is the playing video, switches to the next one
      // (skipping any remaining parts of a multi-part video).
      deleteBtn.click();
      return;
    }

    // No delete button on normal video pages, other lists and in random play.
    try {
      await removeFromWatchLater(aid);
    } catch (err) {
      // Stay on the video, so a failed removal doesn't go unnoticed.
      console.error(LOG_TAG, "Remove from watch later failed", bvid, err);
      showToast(player, "移除稍后再看失败：" + err.message);
      return;
    }
    showToast(player, "已从稍后再看移除");
    // Don't skip a video if the player moved on while the request was running.
    const manifest = player.getManifest();
    if (manifest.bvid !== bvid) {
      return;
    }
    if (manifest.hasNext) {
      // Not the 下一个 button: the control bar is rendered lazily, so the button
      // doesn't exist until the mouse has been over the player.
      player.next();
    } else {
      // Nothing to switch to: finish the video and let Bilibili decide what
      // follows (a recommended video, if that kind of autoplay is on).
      seekToEnd();
    }
  }

  function setRate(rate) {
    const player = getPlayer();
    if (player) {
      // Goes through the player's setting store, so the 倍速 button label and
      // menu highlight stay in sync.
      player.setPlaybackRate(rate);
      showToast(player, "倍速 " + rate + "x");
      return;
    }
    // Player API not available — fall back to the raw media element.
    const video = getVideo();
    if (video) {
      video.playbackRate = rate;
    }
  }

  document.addEventListener(
    "keydown",
    (e) => {
      // Leave modifier combos to the browser / OS.
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) {
        return;
      }
      if (isTyping(e.target)) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "n") {
        clickControl(NEXT_SELECTOR);
      } else if (key === "p") {
        clickControl(PREV_SELECTOR);
      } else if (key === "9") {
        seekToEnd();
      } else if (key === "j") {
        // One video per press: holding the key must not clear the list.
        if (!e.repeat) {
          removeAndGoNext();
        }
      } else if (key === "-") {
        seekForward(60);
      } else if (key === "=") {
        seekForward(5 * 60);
      } else if (RATES[key] !== undefined) {
        // e.key covers both the top-row digits and the numpad.
        setRate(RATES[key]);
      } else {
        return;
      }

      // We handled it — keep the key from reaching any other handler.
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
})();
