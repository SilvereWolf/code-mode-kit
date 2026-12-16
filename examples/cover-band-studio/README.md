# Cover Band Studio · offline catalog review

This portable example checks a saved song index for inconsistent identifiers, duplicate metadata and ambiguous song titles. It includes a fictional five-row fixture. Use Node.js 22 or newer from this directory.

```sh
node --test
node scripts/catalog-digest.mjs
```

## Use a local Sites checkout

Set `studio` to the root of your current Cover Band Studio checkout. Confirm that `.openai/hosting.json` identifies the intended site, `package.json` names `cover-band-studio`, and the checkout contains the expected index. For a read-only review, run this directly from the example directory. Nothing needs to be installed in the checkout.

```sh
studio="/path/to/cover-band-studio/.sites-checkout"
node scripts/catalog-digest.mjs --index "$studio/dist/scores/online-tab-index.json"
```

## Optional project copy

Review the checkout's existing changes first. Check each destination path below for an existing file or symlink and verify that the parent folders are regular directories inside the checkout. If any conflict exists, stop and compare manually. Otherwise copy these four files into the checkout at the same relative paths, preserving unrelated files.

- `CODE_MODE.md`
- `scripts/catalog-digest.mjs`
- `tests/code-mode-catalog.test.mjs`
- `tests/fixtures/code-mode-catalog.json`

Run `node --test tests/code-mode-catalog.test.mjs` from the checkout. See [CODE_MODE.md](CODE_MODE.md) for the review prompt, input limits and interpretation. The optional [skill installer](../../README.md) is independent of this script.

The example never deploys, edits the hosted site, writes to the catalog or contacts any music service. Keep the script and tests outside the public `dist/` directory.
