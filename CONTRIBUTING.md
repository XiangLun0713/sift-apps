# Contribute to Sift

Issues and pull requests are welcome. For a security problem, use [the private way](SECURITY.md) instead of an issue.

## Share a plugin, a look or a pet

You don't need this code for that. In Sift, open Settings, **Marketplace**, and turn on **Let me send in my own**. [The marketplace](marketplace/README.md) says what an item needs.

## Build it yourself

Install [Bun](https://bun.sh) 1.5 or later, [Rust](https://rustup.rs) and Xcode's command line tools, then:

```sh
git clone https://github.com/XiangLun0713/sift-apps.git && cd sift-apps
bun install && bun run app
```

## Change Sift

1. Read [AGENTS.md](AGENTS.md). It is for people and agents alike, and says what must always hold.
2. Branch from `main`, with one subject for each pull request.
3. Run `bun run check` before you open it. [The checks](docs/build/checks.md) has the other commands, and `bun run fix` formats.

[The recipes](docs/build/README.md) show how to add a feature, a setting, a panel or a command. [DESIGN.md](DESIGN.md) says how Sift looks and reads, and [the reasons](docs/why/README.md) explain what seems odd.
