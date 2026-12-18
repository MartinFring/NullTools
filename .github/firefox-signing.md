# Signing the Firefox / Android build

Release Firefox (desktop and Android) only installs add-ons that Mozilla has signed. NullTools is signed on the **unlisted** channel of addons.mozilla.org (AMO): Mozilla signs the file automatically, usually within a few minutes, but the add-on does not get a public store page. You host the signed `.xpi` yourself, on the GitHub release.

The workflow in `.github/workflows/firefox-release.yml` does this for every new version. You only have to set it up once.

## One-time setup

1. **Sign in to AMO.** Go to <https://addons.mozilla.org/developers/> and sign in with a Firefox account. Accept the developer agreement if asked.
2. **Create API credentials.** Open <https://addons.mozilla.org/developers/addon/api/key/> and click **Generate new credentials**. You get a *JWT issuer* (looks like `user:12345:678`) and a *JWT secret*. Keep the secret private; anyone with it can upload add-ons as you.
3. **Add them to GitHub.** In the repository, open **Settings → Secrets and variables → Actions → New repository secret** and add:
   - `AMO_JWT_ISSUER` = the JWT issuer
   - `AMO_JWT_SECRET` = the JWT secret

That's it. The first signed upload creates the add-on on AMO under the id `nulltools@martinfring.github.io` (set in `tools/build_firefox.py`). Don't change that id later, or Firefox will treat it as a different add-on.

## Releasing a version

Follow the usual release routine: bump `version` in `manifest.json`, add a `## X.Y.Z` entry to `CHANGELOG.md`, commit `vX.Y.Z: ...` and push to `main`.

The push changes `manifest.json`, which starts the **Firefox release** workflow. It:

1. skips the run if a release `vX.Y.Z` already exists;
2. builds the package with `python3 tools/build_firefox.py`;
3. if the AMO secrets are set, uploads it to AMO with `web-ext sign --channel unlisted` and waits for the signed file (up to 10 minutes);
4. creates the GitHub release `vX.Y.Z` with the CHANGELOG entry as release notes and attaches:
   - `nulltools-firefox-X.Y.Z.xpi`: the signed build, for release Firefox and Firefox for Android;
   - `nulltools-firefox-X.Y.Z-unsigned.xpi`: the unsigned build, for Firefox Nightly / Developer Edition or for testing.

Without the secrets the release still gets the unsigned build, so nothing breaks before setup.

You can also start it by hand: **Actions → Firefox release → Run workflow**.

## Good to know

- **Every signed upload needs a new version number.** AMO refuses a version it has already seen, even if the first upload failed after it was received. If signing fails, fix the problem, bump to the next patch version and push again.
- **If signing times out or fails**, the release is still created, with only the unsigned build, and the run shows a warning. Mozilla sometimes holds an upload for a manual review (status *Self, Awaiting Review* in *My Add-ons → NullTools → Manage Status & Versions*), which can take days. Once it is approved, download the signed file there and attach it to the release by hand as `nulltools-firefox-X.Y.Z.xpi`.
- **Validation errors** from AMO appear in the workflow log. You can check a build locally first with `npx web-ext lint --source-dir <unzipped build>`.
- **No automatic updates.** Unlisted builds installed from a file don't update themselves. Users install the new `.xpi` from the release page. Listing the add-on publicly on AMO (the *listed* channel, which goes through Mozilla's review) would give one-tap installs and auto-updates on Android; that can be done later with the same id.

## Signing by hand (without GitHub Actions)

```sh
python3 tools/build_firefox.py
mkdir -p dist/src && unzip -q dist/nulltools-firefox-<version>.zip -d dist/src
npx web-ext@8 sign --source-dir dist/src --artifacts-dir dist/signed --channel unlisted \
  --api-key "$AMO_JWT_ISSUER" --api-secret "$AMO_JWT_SECRET"
```

The signed `.xpi` ends up in `dist/signed/`.
