# envguard

**Catch broken `.env` files before your app does.**

envguard checks your environment variables against a small, readable schema. A missing
`DATABASE_URL`, a `PORT` of `80800` or a `NODE_ENV` of `staging` fails in one command (locally,
in CI, or before your container starts) instead of at 3 a.m. in production.

```console
$ npx envguard check

envguard · .env.schema → .env

  ✖ DATABASE_URL  .env:1 must be a full URL, like https://example.com
  ✖ NODE_ENV      .env:3 "staging" must be one of: development, production, test
  ✖ PORT          .env:2 "80800" must be a port number (1-65535)
  ⚠ DEBUG_SQL     .env:6 is not in the schema; add it to the schema or remove it

  ✖ 3 errors  ⚠ 1 warning  · 6 variables in the schema
```

- **Any language.** It reads `.env` files and the process environment, so it works the same for
  Node, Python, Go, PHP, Ruby or a `docker-compose.yml`.
- **One small schema file** that people can read and review in a pull request.
- **Secrets stay secret.** A variable marked `secret` never has its value printed, not even when
  it is wrong.
- **Points at the line.** Every problem names the file and line to fix, and in GitHub Actions it
  is marked right on the pull request.
- **`.env.example` that never goes stale.** `envguard sync` writes it from the schema.
- **Catches leaked keys.** `envguard scan` finds live keys in example files and `.env` files
  committed by mistake.
- **No dependencies.** Nothing to audit but envguard itself.

## Quick start

```sh
# 1. Write a schema from the .env.example and .env you already have
npx envguard init

# 2. Review the guessed types in .env.schema, then check
npx envguard check
```

`init` only uses your values to guess types: it never copies a value into the schema.

## The schema

`.env.schema`, one variable per line:

```ini
# NAME = type [required|optional] [secret] [default=value]  # description
DATABASE_URL   = url(postgres,postgresql)  secret      # where the app keeps its data
PORT           = port                      default=3000
NODE_ENV       = enum(development,production,test)
API_TIMEOUT_MS = int(min=100,max=60000)    default=5000
SESSION_SECRET = string(min=32)            secret
SENTRY_DSN     = url                       optional secret
ADMIN_EMAIL    = email
FEATURE_FLAGS  = json                      optional
```

A variable is **required** unless it is marked `optional` or has a `default=`. An empty value
counts as not set.

| Type | Accepts |
|---|---|
| `string`, `string(min=,max=)` | any text, optionally with a length range |
| `int`, `int(min=,max=)` | whole numbers |
| `number`, `number(min=,max=)` | any number, `1.5`, `1e3` |
| `bool` | `true`/`false`, `1`/`0`, `yes`/`no`, `on`/`off` |
| `port` | `1` to `65535` |
| `url`, `url(https,postgres)` | a full `scheme://` URL, optionally limited to some schemes |
| `email` | an email address |
| `enum(a,b,c)` | exactly one of the listed values |
| `json` | valid JSON |

## Keep `.env.example` in step: `envguard sync`

```sh
npx envguard sync            # write .env.example from the schema
npx envguard sync --check    # change nothing; fail if .env.example is out of date (for CI)
```

Every variable appears once, in schema order, with its type and description as a comment.
Secret variables are always left empty; others keep a valid example value already in the file,
or take their default.

```ini
# where the app keeps its data (url(postgres,postgresql), required, secret)
DATABASE_URL=

# port, default 3000
PORT=3000
```

## Find leaked secrets: `envguard scan`

```console
$ npx envguard scan

envguard scan · 3 files

  ✖ .env.example:4  STRIPE_KEY  looks like a live Stripe secret key (sk_l…, 32 chars)
  ✖ .env.production           is committed to Git: add it to .gitignore, remove it from the repository and rotate its secrets
  ⚠ config/app.env:2  SESSION_SECRET  looks like a real secret: a long random value in a secret-named variable (a8F3…, 40 chars)
```

By default it scans every env file Git tracks below the current folder, plus example files not
committed yet. Pass file names to scan those instead. It recognises AWS, GitHub, Stripe, Slack,
Anthropic, OpenAI, Google and SendGrid keys, private keys, JSON Web Tokens and passwords in URLs
to non-local hosts, and warns about long random values in secret-named variables. Placeholders
like `changeme`, `<your-key>` or `sk_live_xxxx` are ignored. A match is only ever shown
shortened.

## GitHub Action

Problems are marked on the lines of the pull request, no token needed:

```yaml
name: envguard
on: [pull_request]
jobs:
  env:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: Valintes/envguard@v0
        with:
          command: sync
          args: --check
      - uses: Valintes/envguard@v0
        with:
          command: scan
      - uses: Valintes/envguard@v0
        with:
          command: check
          args: --env .env.ci
```

| Input | Default | |
|---|---|---|
| `command` | `check` | `check`, `sync` or `scan` |
| `args` | | extra arguments, e.g. `--process --strict` |
| `working-directory` | `.` | where to run, for a monorepo package |

Outside the Action, `--format github` prints the same annotations.

## Commands

```text
envguard check [options]     (the default command)
  -e, --env <file>      a .env file to check; repeat to layer files, later ones win (default: .env)
  -s, --schema <file>   the schema file (default: .env.schema)
  -p, --process         also check the process environment, which wins over files
      --strict          variables missing from the schema are errors, not warnings

envguard init [options]
  -f, --from <file>     a file to learn from; repeat for several (default: .env.example and .env)
  -s, --schema <file>   where to write the schema (default: .env.schema)
      --force           overwrite an existing schema

envguard sync [options]
  -o, --example <file>  the example file to write (default: .env.example)
  -s, --schema <file>   the schema file (default: .env.schema)
      --check           change nothing; exit 1 if the example file is out of date

envguard scan [files...]
      --strict          warnings count as problems too

All commands
  --format <name>       pretty (default), json, or github (annotations for GitHub Actions)
  --json                the same as --format json
```

Exit codes: `0` all good, `1` problems found, `2` envguard could not run (no schema, a file
that does not exist, a bad option).

### Layering files

```sh
npx envguard check --env .env --env .env.local
```

### In CI, where variables are not in a file

```yaml
- run: npx envguard check --process
  env:
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
    PORT: 8080
```

`--process` reads only the variables the schema declares, so the rest of the environment is
never looked at or reported.

### Before your app starts

```dockerfile
CMD npx envguard check --process && node server.js
```

## Use it from code

```ts
import { readFileSync } from 'node:fs';
import { check, parseDotenv, parseSchema } from 'envguard';

const schema = parseSchema(readFileSync('.env.schema', 'utf8'));
const result = check(schema, '.env.schema', [
  { label: '.env', kind: 'file', parsed: parseDotenv(readFileSync('.env', 'utf8')) },
]);
if (result.errors > 0) process.exit(1);
```

## Roadmap

- Standalone binaries, for machines without Node
- Runtime packages for Python and Go that read the same schema
- Editor support for `.env.schema`

Ideas and bug reports are welcome in [issues](https://github.com/Valintes/envguard/issues).

## License

[MIT](LICENSE). Made by [Valintes](https://github.com/Valintes).
