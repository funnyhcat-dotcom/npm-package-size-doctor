# Demo

```bash
node bin/npm-package-size-doctor.js examples/good --profile strict
node bin/npm-package-size-doctor.js examples/bad --fail-on-error
node bin/npm-package-size-doctor.js examples/good --format markdown
```

Use it before `npm publish` or inside CI to catch oversized packages, broken entrypoints, accidental secrets, and publish junk.
