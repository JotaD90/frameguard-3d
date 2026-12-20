# First release checklist

This project can be tested locally without a GitHub account. The publishing steps below are intentionally manual and require repository-owner approval.

1. Run `npm test`, then `npm run demo`. Open the espresso lab, export a JSON report, and verify that a changed workload blocks comparison. See [Validation](../VALIDATION.md) for what has actually been exercised.
2. Review [LICENSE](../LICENSE) and confirm the copyright attribution before publishing. The WebGL espresso fixture is original procedural geometry in this repo; there are no Unreal models, textures, fonts or third-party assets bundled in the showcase.
3. Before the first commit, configure **local** Git author name and email with the chosen public alias and GitHub-provided `noreply` address, not your personal email. Check staged files, commit author and remote owner/name. Do not include raw benchmark exports or unpublished assets.
4. Push only after approval. Verify the default branch and GitHub Actions results. Configure GitHub Pages from the default branch and its root, then verify the hosted landing page, relative image links and the live lab. The local server's CLI is not a Pages feature.
5. For a useful first issue or contribution, ask a real WebGL project to verify the integration and share a minimal reproducible report. Record that feedback honestly and do not claim independent adoption before it happens.
