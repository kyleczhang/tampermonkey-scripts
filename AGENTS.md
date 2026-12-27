# AGENTS.md

A flat collection of standalone Tampermonkey userscripts for the owner's personal use: one `.js` file per script, no build step, no tests.

## Distribution

Tampermonkey updates each script from its raw file on `main`, so pushing to `main` publishes it.

- **Bump `@version` whenever a script changes**, or the update never ships: the last component for an ordinary fix, the middle one for a medium-to-large rework.
- Renaming, merging, splitting or deleting scripts is fine.

## Commit messages

Keep them plain: no `Co-Authored-By` trailers or any other AI attribution.

## How to write a script: study the site first

Each script should be the best implementation for its target site. When a request points to another script, take only the wanted behavior from it; the implementation must come from the target site's own mechanism, not from the other script's structure.

1. **Investigate the live site before writing code.** Open the site in a browser and find out how it performs the action itself: which control triggers it, which page globals or player objects exist, which handler runs, where the resulting state is stored and whether it persists across navigations, which native shortcuts exist, and what feedback the site shows. Read the minified handler source when needed. Check SPA behavior as well: multiple mounted instances, remounts on navigation, overlays.
2. **Drive the site's own mechanism.** Trigger the action through the path that runs the site's complete logic (its own UI control, its own API, or its native shortcut), so the UI, the persisted state and any side effects stay in sync. Writing raw state directly is acceptable only once it is verified to be equivalent.
3. **Write the code around what you found.** Comments explain which mechanism the code relies on and why that path was chosen. Resolve live objects when they are used instead of caching them at startup. If the required control or object is unavailable, do nothing and leave the event to the site rather than applying a partial change.
4. **Verify in a real browser with real input.** Inject the script into the page and exercise it with real key presses and clicks, not only synthetic events. Check the state the site keeps afterwards, not just the immediate effect, and cover edge cases and every kind of page the script matches. The installed copy of the script also runs on the page, so tell apart which copy reacted.
5. **Rule out other extensions** when behavior in the browser is unexplained: content scripts can swallow keys or override page state. Report such a cause to the owner instead of coding around it.

## Markdown

Don't hard-wrap paragraphs; break lines only where it is semantically meaningful.
