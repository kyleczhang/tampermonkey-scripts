# Douyin web (www.douyin.com) — how the site works

Findings from inspecting the live site while building `douyin-custom-keyboard-shortcuts.js`. Last verified 2026-11-30. Douyin ships often and its bundle is minified, so treat class names and internal method names as "true when written" and re-check them in the browser before relying on them.

## Pages that play video

- Feed: `/?recommend=1` (推荐) and `/jingxuan` (精选). Swiping/scrolling moves between items; ↓ / ↑ (or mouse wheel) switches videos.
- Following feed: `/follow` (关注) — the same slide feed, but only accounts the user follows. Details below.
- Single video: `/video/<aweme id>`.
- Video modal: any page with `?modal_id=<aweme id>` (e.g. opening a video from 精选, search or a user page). The page behind the modal stays mounted and may keep its own player.
- Live streams use a different player (`LivePlayer_PreCreatePlayer`; the `<video>` is not inside an `.xgplayer`, and there are no xgplayer controls and no 倍速 menu). They show up as items inside the feeds too, not only on live-room pages.

Feed structure: `[data-e2e="slideList"]` > `[data-e2e="feed-item"]` > one of `[data-e2e="feed-active-video"]` (the on-screen video item), `[data-e2e="feed-video"]` (an off-screen video item; the attribute value switches as items become active) or `[data-e2e="feed-live"]` (a live-stream item). Feed items carry the aweme id in `data-e2e-vid`.

### The following feed (`/follow`)

- Left column: a 列表 panel with its own search box (`搜索用户名或抖音号`, an `<input>`), the accounts that are live now (正在直播) and the full following list (我的关注).
- The feed **starts with live-stream items** of followed accounts who are live, then their recent videos. A live item shows "点击或按 F 进入直播间" (`F` opens the live room).
- If the page opens on a live item, `window.player` is `undefined` until the first video item becomes active.
- After the last recent update an overlay "近14天的关注更新都看完了 · 去推荐页" covers the video; older videos still follow below it.
- Rate persistence and seeking behave as on the recommend feed (the same xgplayer and `sessionStorage` key).

## Players: many on the page, `window.player` is the current one

The player is ByteDance's **xgplayer (v3)**. Douyin keeps several instances mounted at once: the active feed item plus preloaded neighbours, the page behind a modal, and a hidden pre-created live player `<video>`. So `document.querySelector("video")` is the wrong way to find "the" video.

`window.player` is the xgplayer instance Douyin itself treats as current. It is repointed whenever the feed moves on to a video or a modal opens, on the feeds, on `/video/` pages and in modals alike.

**Caveat: it is not cleared when the feed moves on to a live-stream item.** It stays pointing at the previous video's player, which is still connected but now off screen and paused. Code that trusts `window.player` blindly will change the rate / seek an invisible video while a live stream is showing. Only trust it while `player.root` is on screen (its bounding rect intersects the viewport); otherwise treat the page as having no controllable video.

Useful members:

- `player.root` — the `.xgplayer` element of the current player (contains the controls; good mount point for overlays, also visible in (web) fullscreen).
- `player.video` — the current `<video>`; its `src` is a `blob:` URL (MSE).
- `player.playbackRate`, `player.currentTime`, `player.duration`, `player.paused`.
- `player.plugins` — the plugin instances by name (`keyboard`, `progress`, `time`, `prompt`, `playnext`, `danmakuplugin`, `watchlaterplugin`, …). Several Douyin-specific plugins have obfuscated / hashed names; find them by duck typing (e.g. the one with an `onPlayratioClick` method), not by name.

Scripts run with `@grant none`, so they share the page world and can read `window.player` directly.

## Playback rate (倍速)

UI: the control bar's `xg-icon.xgplayer-playback-setting`, label `.xgplayer-setting-playbackRatio` (shows `倍速` at 1x, otherwise e.g. `1.5x`), and the menu items `.xgplayer-playratio-item[data-id]` with `data-id` = `0.75`, `1.0`, `1.25`, `1.5`, `1.75`, `2.0`, `3.0`; the selected one has class `select`. The items are always in the DOM (no hover needed) and a programmatic `.click()` works.

What a menu pick does (the 倍速 plugin's `onPlayratioClick({ rate, click_method, notStorage })`):

1. Returns early if the rate already equals `player.playbackRate`.
2. Calls Douyin's React handler `config.onRatioClick`, which saves the rate to **`sessionStorage["player_playbackratio"]`** (plus analytics).
3. `onPlayRatioChange(rate)` sets `player.config.defaultPlaybackRate` and `player.playbackRate`, and re-renders the label.

Every newly created player runs `updatePlayBackRatio`, which reads `sessionStorage["player_playbackratio"]` (default 1). That is why a picked rate carries over to the next video within the tab.

Consequence: **change the rate by clicking the menu item.** Setting `video.playbackRate` or `player.playbackRate` directly changes the current video only — the label goes out of sync and the next swipe resets the rate.

Douyin's keyboard plugin also has `playbackRate: 2`, the temporary speed while a key is long-pressed.

## Seeking

Douyin's own ← / → seek by 5 s (`keyboard` plugin `seekStep: 5`; a held key seeks by half the step). Its implementation simply assigns the clamped time: `player.currentTime = Math.min(currentTime + step, duration)`. Assigning `video.currentTime` directly is equivalent: jumps into unbuffered regions resume playing and the time label / progress bar follow.

Seeking to exactly `duration` behaves like the video finishing (autoplay to the next item if 连播 is on).

## Feedback / toasts

Douyin shows **no feedback** for rate changes or arrow-key seeks, and the control bar auto-hides. The xgplayer `prompt` plugin exists but `player.plugins.prompt.show(...)` throws (its element is never rendered). If a script wants feedback, it has to draw its own overlay; appending it to `player.root` keeps it visible in fullscreen.

## Keyboard

- xgplayer's `keyboard` plugin listens on `document` (`isGlobalTrigger: true`). Its `keyCodeMap` includes space (play/pause), ← / → / ↑ / ↓, Esc, `A`, `D`, `W` (`changePrev`) and `S` (`changeNext`); some entries are disabled per page because Douyin handles them in its own code (e.g. ↑ / ↓ on the feed).
- Douyin's own shortcut panel lists `H` 进入全屏, `Y` 网页全屏, `U` 小窗模式, `L` 稍后再看, `J` 清屏, `K` 自动连播. On a live-stream item in a feed, `F` enters the live room.
- Digits and the punctuation keys `[ ] \ ; ' - =` are not used by Douyin, so a script can take them without overriding anything.
- Text inputs to exclude when handling keys: the search box `input[data-e2e="searchbar-input"]`, the danmaku `<input>` (placeholder 发一条友好的弹幕吧), the `/follow` 列表 search `<input>`, and the contenteditable comment editor.

## Things that interfere while testing

The owner's own installed copy of the script (Tampermonkey) also runs on every Douyin page. When testing an injected new version, the installed old version reacts to the same keys, so check which copy did what. Different toast class names, or a key that only the new version handles, make this easy to tell.

Both of these showed up on the owner's Chrome and look like script bugs:

- **Surfingkeys** swallows all digit keys (it uses them as count prefixes) in a window-capture listener, so no page listener ever sees them. Fix: block `douyin.com` in Surfingkeys or disable it.
- **Video Speed Controller** reverts any rate change to 1x back to its own remembered speed (its `handleSpeedChange`). Douyin's menu then shows 1.0x while the video keeps playing faster. Fix: blacklist `douyin.com` in VSC.

How to tell: a listener added from page JS on `window` in the capture phase that never fires means an extension (isolated world) consumed the event earlier. Monkey-patching `Event.prototype.stopPropagation` from the page will not catch it, since extensions run in an isolated world. For property fights, wrap the setter on the element (`Object.defineProperty(video, "playbackRate", …)`) and log `new Error().stack`: `chrome-extension://<id>/…` frames name the culprit.
