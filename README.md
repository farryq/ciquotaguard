# ciquotaguard

Zero-dependency local **CI/CD Cost, Runner & Timeout Auditor** for GitHub Actions — catches missing `timeout-minutes` (6h hung-runner bills), 10× `macos-latest` runner waste, missing `concurrency: cancel-in-progress`, missing dependency caching, and long artifact retention with SARIF 2.1.0, Baseline PR Diffing, `--staged`, and `action.yml`.

```bash
npx @farryq/ciquotaguard --demo
npx @farryq/ciquotaguard . --sarif --output ciquotaguard.sarif
```

## License
MIT
