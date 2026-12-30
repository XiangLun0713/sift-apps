A workflow holds the keys of a repository. This plugin marks new lines in `.github/workflows` that

- run with your secrets for a pull request from a stranger,
- give the right to write,
- put text that a stranger wrote into a command,
- use the action of someone else by a tag, which can become other code later,
- run what they have just downloaded, or let a check be green although it failed.

Actions by GitHub, and those of the owner of the repository, count as known. To trust more, change `TRUSTED` at the top of its code.
