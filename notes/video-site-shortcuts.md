# Video-site keyboard shortcuts — the shared scheme

The owner uses the same muscle memory on every video site. This is the key map and the conventions that `youtube-custom-keyboard-shortcuts.js`, `bilibili-custom-keyboard-shortcuts.js` and `douyin-custom-keyboard-shortcuts.js` implement, distilled so a new site (or a new key) stays consistent. The map is what to keep the same; how each key is implemented should follow the target site's own mechanism (see "How to write a script" in `AGENTS.md`).

## Key map

| Key       | Action                                                                                                  | YouTube                                        | Bilibili                                                                   | Douyin                                                        |
| --------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `1`       | 1x                                                                                                      | ✓                                              | ✓                                                                          | ✓                                                             |
| `2`       | 1.5x                                                                                                    | ✓                                              | ✓                                                                          | ✓                                                             |
| `3`       | 2x                                                                                                      | ✓                                              | ✓                                                                          | ✓                                                             |
| `4`       | 3x                                                                                                      | ✓                                              | ✓                                                                          | ✓                                                             |
| `5`       | 4x                                                                                                      | ✓                                              | —                                                                          | — (no 4x in Douyin's menu)                                    |
| `6`–`9`   | swallowed so a stray press can't use YouTube's native "seek to N0%"; `0` is left native (seek to start) | ✓                                              | `9` = done with this video: remove it from 稍后再看 and go to the next one | —                                                             |
| `[` / `]` | step the rate down / up one rung, stopping at either end                                                | ladder 0.25 / 0.5 / 1 / 1.25 / 1.5 / 2 / 3 / 4 | —                                                                          | the 倍速 menu: 0.75 / 1 / 1.25 / 1.5 / 1.75 / 2 / 3           |
| `\`       | toggle: away from 1x → 1x (remember the rate); at 1x → back to the remembered rate, or 2x if none       | ✓                                              | —                                                                          | ✓ (also forgets the remembered rate after any other rate key) |
| `;` / `'` | seek back / forward 5 s                                                                                 | ✓ (native ← / →)                               | —                                                                          | ✓                                                             |
| `-`       | skip forward 1 min                                                                                      | ✓                                              | ✓                                                                          | ✓                                                             |
| `=`       | skip forward 5 min                                                                                      | **10 min**                                     | ✓                                                                          | ✓                                                             |
| `n` / `p` | next / previous video or episode                                                                        | ✓ (native Shift+N / Shift+P)                   | ✓ (player's 下一个 / 上一个 buttons)                                       | —                                                             |
| `j`       | jump to the end of the video                                                                            | —                                              | ✓                                                                          | —                                                             |

Other key-driven features on these sites, in separate scripts:

- YouTube, `youtube-watch-later-toggle.js`: `Shift+W` toggles the current video in Watch Later.
- Bilibili 动态 feed, `bilibili-dynamic-batch-toview.js`: `Option/Alt+Shift+B` toggles multi-select mode for batch 稍后再看, `Esc` leaves it.

Known inconsistencies, deliberate or not: `=` is 10 min on YouTube but 5 min elsewhere; Bilibili has no `[ ] \ ; '` yet; only YouTube has `5` = 4x.
