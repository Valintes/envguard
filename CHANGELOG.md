# Changelog

## 0.1.0

First release.

- `envguard check`: checks `.env` files and the process environment against `.env.schema`, for
  missing, empty, mistyped, unknown and duplicated variables, with the file and line of each.
- `envguard init`: writes a schema from `.env.example` and `.env`, guessing types and marking
  likely secrets, without copying any value.
- Types: `string`, `int`, `number`, `bool`, `port`, `url`, `email`, `enum`, `json`.
- Values of `secret` variables are never printed.
- `--json` output, layered `--env` files, `--strict`, `--process` for CI.
