# usage-band

A Claude Code mod that adds a row above the prompt with your current usage and context:

```
5h 42% (reset 16:10) · week 18% (reset jeu 09:00) · ctx 87k/200k (43%)
```

- **5h** and **week**: how much of the 5-hour and weekly usage windows is used, and when each resets (with the day when it is not today). A window past its reset reads 0% until the next reply measures it again.
- **ctx**: the tokens in the current context window, out of the model's window size.
- Each figure is dim while low, then turns yellow and red as it nears its limit (5h: 75% / 90%, week: 80% / 95%, context: 70% / 85%).

The row sits under every other row above the prompt. The usage windows show on a Claude subscription only; on an API key the row shows the context alone. It reads Claude Code's own usage figures, and reads no files and makes no network requests.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install usage-band --marketplace marierigal/usage-band
```

Answer `y` to add the marketplace, then pick a scope. From a shell:

```
claude plugin install usage-band --marketplace marierigal/usage-band
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `marierigal/usage-band`, then Add plugin.

## License

MIT
