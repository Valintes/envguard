# Changelog

## 0.2.0

- `envguard sync`: writes `.env.example` from the schema, with each variable's type and
  description; `--check` fails when it is out of date.
- `envguard scan`: finds live keys (AWS, GitHub, Stripe, Slack, Anthropic, OpenAI, Google,
  SendGrid), private keys, JSON Web Tokens and URL passwords in env files, warns about long
  random values in secret-named variables, and flags real `.env` files committed to Git. Matches
  are only shown shortened.
- GitHub Action (`uses: Valintes/envguard@v0`): runs `check`, `sync` or `scan` and marks each
  problem on its line in the pull request.
- `--format pretty|json|github` on every command; a missing variable is annotated on its schema
  line.

## 0.1.0

First release.

- `envguard check`: checks `.env` files and the process environment against `.env.schema`, for
  missing, empty, mistyped, unknown and duplicated variables, with the file and line of each.
- `envguard init`: writes a schema from `.env.example` and `.env`, guessing types and marking
  likely secrets, without copying any value.
- Types: `string`, `int`, `number`, `bool`, `port`, `url`, `email`, `enum`, `json`.
- Values of `secret` variables are never printed.
- `--json` output, layered `--env` files, `--strict`, `--process` for CI.
